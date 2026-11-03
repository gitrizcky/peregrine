import { describe, expect, it } from "vitest";
import { parseCsv, parseImportDate, previewClickUp, safeDocumentUrl } from "./clickup";
const options = { dateOrder: "MDY" as const, timezone: "Asia/Jakarta", omitInvalidDates: false };
const csv = (rows: string[]) => ['Task ID;Task Name;Parent ID;Start Date Text;Due Date Text;Task Content;Checklists;Comments;Attachments;Assignees;Tags;Priority;Status;List Name', ...rows].join('\n');
const task = (id: string, parent = 'null') => `${id};Task ${id};${parent};;;;{};[];[];[Person];[Tag];2;preprod;Demo`;
describe("ClickUp parsing", () => {
  it("reads BOM, quoted semicolons, multiline content and escaped quotes", () => {
    const rows = parseCsv('\uFEFFTask ID;Task Name;Task Content\r\na;"A; task";"first\nsecond ""quoted"" line"');
    expect(rows[0]['Task Name']).toBe('A; task');expect(rows[0]['Task Content']).toBe('first\nsecond "quoted" line');
  });
  it("reads comma-delimited original exports", () => { expect(parseCsv('Task ID,Task Name\na,Task')[0]['Task ID']).toBe('a'); });
  it("rejects malformed rows and duplicate headers", () => {
    expect(()=>parseCsv('Task ID;Task Name\na;Name;extra')).toThrow('fields');
    expect(()=>parseCsv('Task ID;Task Name;Task Name\na;b;c')).toThrow('duplicate');
    expect(()=>parseCsv('Task ID,Task Name\na,"open')).toThrow('unclosed');
  });
  it("limits file size and row count", () => {
    expect(()=>parseCsv('x'.repeat(500001))).toThrow('500 KB');
    expect(()=>parseCsv(['Task ID;Task Name',...Array.from({length:501},(_,i)=>`${i};Task`)].join('\n'))).toThrow('500 tasks');
  });
  it("flattens grandchildren under their top-level ancestor independent of row ordering", () => {
    const rows=previewClickUp(csv([task('child','root'),task('grandchild','child'),task('root')]),options);
    expect(rows[1].flatParent).toBe('root');expect(rows[1].parent).toBe('child');expect(rows[1].warnings.join(' ')).toContain('flattened');
    expect(rows[0].flatParent).toBe('root');expect(rows[2].flatParent).toBeNull();
  });
  it("marks top-level tasks with exported children as epics only", () => {
    const rows=previewClickUp(csv([task('child','root'),task('grandchild','child'),task('root'),task('solo')]),options);
    expect(rows.map(r=>[r.externalId,r.isEpic])).toEqual([['child',false],['grandchild',false],['root',true],['solo',false]]);
  });
  it("promotes missing parents and rejects circular or repeated source IDs", () => {
    const missing=previewClickUp(csv([task('a','missing')]),options)[0];expect(missing.flatParent).toBeNull();expect(missing.warnings.join(' ')).toContain('not in this export');
    expect(previewClickUp(csv([task('a','b'),task('b','a')]),options).every(row=>row.errors.includes('Circular parent relationship.'))).toBe(true);
    expect(previewClickUp(csv([task('a'),task('a')]),options)[1].errors.length).toBeGreaterThan(0);
  });
  it("maps priorities, names, tags and checks source JSON", () => {
    const row=previewClickUp(csv([task('a')]),options)[0];expect(row.priority).toBe('High');expect(row.assignees).toEqual(['Person']);expect(row.tags).toEqual(['Tag']);
    const invalid=previewClickUp('Task ID;Task Name;Checklists\na;A;not json',options)[0];expect(invalid.errors.join(' ')).toContain('checklist JSON');
  });
});
describe("ClickUp dates", () => {
  it("prefers precise readable values and preserves the explicit GMT+7 day", () => {
    expect(parseImportDate('7/31/2026, 1:23:22 PM GMT+7','1.78548E+12',options)).toEqual({date:'2026-07-31',instant:'2026-07-31T06:23:22.000Z'});
    expect(parseImportDate('5/8/2026, 12:10:00 AM GMT+7','',options)?.date).toBe('2026-05-08');
  });
  it("accepts ISO date-only, explicit DMY and precise numeric timestamps", () => {
    expect(parseImportDate('2026-10-23','',options)).toEqual({date:'2026-10-23',instant:null});
    expect(parseImportDate('23/10/2026','',{...options,dateOrder:'DMY'})?.date).toBe('2026-10-23');
    expect(parseImportDate('',String(Date.parse('2026-10-22T18:00:00Z')),options)?.date).toBe('2026-10-23');
  });
  it("rejects scientific notation without readable dates and impossible calendar days", () => {
    expect(()=>parseImportDate('','1.78548E+12',options)).toThrow('rounded');
    expect(()=>parseImportDate('2/30/2026','',options)).toThrow('calendar');
    expect(()=>parseImportDate('2026-02-30','',options)).toThrow('calendar');
  });
  it("blocks invalid dates by default and omits only with explicit opt-in", () => {
    const source='Task ID;Task Name;Due Date\na;A;1.78E+12';
    expect(previewClickUp(source,options)[0].errors).toHaveLength(1);
    const row=previewClickUp(source,{...options,omitInvalidDates:true})[0];expect(row.errors).toHaveLength(0);expect(row.due).toBeNull();expect(row.warnings.join(' ')).toContain('omitted');
  });
  it("does not silently reverse start and due dates", () => {
    const source='Task ID;Task Name;Start Date Text;Due Date Text\na;A;2026-11-01;2026-10-01';
    expect(previewClickUp(source,options)[0].errors.join(' ')).toContain('after due');
  });
});
describe("document links", () => {
  it("retains real SharePoint/OneDrive links and refuses file attachments or unsafe schemes", () => {
    expect(safeDocumentUrl('https://example.sharepoint.com/:w:/r/team/spec')).toBeTruthy();
    expect(safeDocumentUrl('https://1drv.ms/w/document')).toBeTruthy();
    for(const url of ['javascript:alert(1)','http://example.com/file.pdf','https://user:secret@example.com/file.pdf','https://x.clickup-attachments.com/image.png','https://example.sharepoint.com.evil.test/file']) expect(safeDocumentUrl(url)).toBeNull();
  });
  it("imports document references from content and attachment JSON without downloading files", () => {
    const row=previewClickUp('Task ID;Task Name;Task Content;Attachments\na;A;See https://example.sharepoint.com/spec;[{"title":"image","url":"https://x.clickup-attachments.com/image.png"}]',options)[0];
    expect(row.documents).toEqual([{name:'Imported document',url:'https://example.sharepoint.com/spec'}]);expect(row.ignoredFiles).toBe(1);
  });
});
