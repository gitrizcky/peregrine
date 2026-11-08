import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { previewClickUp } from "../../../apps/web/src/lib/import/clickup";
import { importedDescriptionHtml, legacyImportedDescriptionCandidates, legacyImportedDescriptionHtml } from "../../../apps/web/src/lib/import/clickup-content";
import { sanitizeDescriptionHtml } from "../../../apps/web/src/lib/rich-text/sanitize";
import { E2E_DATABASE_URL, MAYA } from "../env";
import { emailHash, encryptEmail } from "../../../packages/database/src/email-crypto";
import { openView, taskRow, uniqueName } from "./helpers";
function sourceCsv(suffix: string) {
  const headers=['Task ID','Task Name','Parent ID','Task Content','Status','Priority','Due Date','Due Date Text','Start Date Text','Date Created Text','Assignees','Tags','List Name','Checklists','Comments','Attachments'];
  const make=(id:string,title:string,parent:string,content='')=>[id,title,parent,content,`import-preprod-${suffix}`,'2','1.77819E+12','5/8/2026, 4:00:00 AM GMT+7','5/1/2026, 4:00:00 AM GMT+7','4/21/2026, 2:05:28 PM GMT+7','[Maya Chen]','[Imported]',`Imported board ${suffix}`,'{}','[]','[]'];
  const root=make(`root-${suffix}`,`Import root ${suffix}`,'null',String.raw`- Specification https://example.sharepoint.com/spec\\n- Review payload mapping\\n\\nReady&#x20;for SIT`);
  root[13]=JSON.stringify({Review:['Check implementation','Check acceptance']});
  root[14]=JSON.stringify([{text:'Original source comment',date:'4/21/2026, 2:05:28 PM GMT+7'}]);
  root[15]=JSON.stringify([{title:'Specification',url:'https://example.sharepoint.com/spec'},{title:'Image',url:'https://example.clickup-attachments.com/image.png'}]);
  return [headers,make(`grand-${suffix}`,`Import grandchild ${suffix}`,`child-${suffix}`),make(`child-${suffix}`,`Import child ${suffix}`,`root-${suffix}`),root,make(`orphan-${suffix}`,`Import orphan ${suffix}`,'missing-parent')].map(row=>row.map(value=>'"'+value.replace(/"/g,'""')+'"').join(';')).join('\n');
}
test('ClickUp import flattens tasks, preserves dates and document links, persists checklists, and skips retries',async({page,browser,baseURL})=>{
  const suffix=uniqueName('csv').replace(/\s/g,'-'); const csv=sourceCsv(suffix);
  await openView(page,'Settings');await page.getByRole('navigation',{name:'Settings sections'}).getByRole('link',{name:'Import',exact:true}).click();
  const panel=page.getByRole('region',{name:'ClickUp import'});
  await panel.getByLabel('ClickUp CSV file').setInputFiles({name:'synthetic-clickup.csv',mimeType:'text/csv',buffer:Buffer.from(csv)});
  await expect(panel.getByText(/Nested task flattened under/)).toBeVisible();
  await expect(panel.getByText(/Parent missing-parent is not in this export/)).toBeVisible();
  const requestPromise=page.waitForRequest(req=>req.method()==='POST'&&!!req.headers()['next-action']);
  await panel.getByRole('button',{name:'Validate preview',exact:true}).click();
  const validationRequest=await requestPromise;
  await expect(panel.getByRole('status')).toContainText('Ready: 4 new tasks');
  const commitPromise=page.waitForRequest(req=>req.method()==='POST'&&!!req.headers()['next-action']);
  await panel.getByRole('button',{name:'Import 4 tasks',exact:true}).click();
  const commitRequest=await commitPromise;
  await expect(panel.getByRole('status')).toContainText('Import complete: 4 tasks imported');
  await expect(panel.getByRole('status')).toContainText('2 checklist items, 1 comments, 1 document links');
  // Repeated confirmations of the same batch are safe, including concurrently arriving requests.
  const replay=()=>page.request.post(commitRequest.url(),{headers:{'Next-Action':commitRequest.headers()['next-action'],'Content-Type':commitRequest.headers()['content-type']},data:commitRequest.postData()!});
  const repeats=await Promise.all([replay(),replay()]);for(const response of repeats)expect(response.status()).toBe(200);
  const sql=postgres(E2E_DATABASE_URL,{max:1});
  let teamId='';
  try{
    const imported=await sql`select i.*,s.external_id from peregrine.clickup_import_tasks s join peregrine.issues i on i.id=s.issue_id where s.external_id like ${'%'+suffix}`;
    expect(imported).toHaveLength(4);const root=imported.find(row=>row.external_id===`root-${suffix}`)!;teamId=root.team_id;
    expect(imported.find(row=>row.external_id===`child-${suffix}`)!.parent_id).toBe(root.id);
    expect(imported.find(row=>row.external_id===`grand-${suffix}`)!.parent_id).toBe(root.id);
    expect(imported.find(row=>row.external_id===`orphan-${suffix}`)!.parent_id).toBeNull();
    // Stored HTML is sanitized: the bare URL becomes a link with the forced target and rel, and the source notes follow a rule.
    expect(root.description).toContain('<ul><li><p>Specification <a href="https://example.sharepoint.com/spec" target="_blank" rel="noopener noreferrer nofollow">https://example.sharepoint.com/spec</a></p></li><li><p>Review payload mapping</p></li></ul>');
    expect(root.description).toContain(`<hr /><ul><li><p>Imported from ClickUp: root-${suffix}</p></li>`);
    expect(root.description).not.toContain('\\n');
    expect(root.priority).toBe('High');expect(root.assignee_ids).toHaveLength(1);
    expect(new Date(root.due_date).toISOString().slice(0,10)).toBe('2026-05-08');expect(new Date(root.planned_start).toISOString().slice(0,10)).toBe('2026-05-01');
    expect(new Date(root.created_at).toISOString()).toBe('2026-04-21T07:05:28.000Z');
    const docs=await sql`select * from peregrine.attachments where issue_id=${root.id}`;expect(docs).toHaveLength(1);expect(docs[0].type).toBe('onedrive');
    const notices=await sql`select * from peregrine.notification_outbox where issue_id=${root.id}`;expect(notices).toHaveLength(0);
    const comments=await sql`select * from peregrine.comments where issue_id=${root.id}`;expect(comments[0].body).toContain('original author unavailable');
  }finally{await sql.end();}
  await panel.getByRole('button',{name:'Validate preview',exact:true}).click();await expect(panel.getByRole('status')).toContainText('0 new tasks; 4 duplicates skipped');
  // Re-upload can repair exact legacy descriptions, while retaining manual edits and all related records.
  const sourceRows=previewClickUp(csv,{dateOrder:'MDY',timezone:'Asia/Jakarta',omitInvalidDates:false});
  const sourceRoot=sourceRows.find(row=>row.externalId===`root-${suffix}`)!;
  const sourceChild=sourceRows.find(row=>row.externalId===`child-${suffix}`)!;
  const repairDb=postgres(E2E_DATABASE_URL,{max:1});
  try {
    await repairDb`update peregrine.issues set description=${legacyImportedDescriptionCandidates(sourceRoot)[2]} where id=(select issue_id from peregrine.clickup_import_tasks where team_id=${teamId} and external_id=${sourceRoot.externalId})`;
    await repairDb`update peregrine.issues set description=${legacyImportedDescriptionHtml(sourceChild)+'<p>Manual edit</p>'} where id=(select issue_id from peregrine.clickup_import_tasks where team_id=${teamId} and external_id=${sourceChild.externalId})`;
  }finally{await repairDb.end();}
  await panel.getByRole('checkbox',{name:/Repair description formatting/}).check();
  await panel.getByRole('button',{name:'Validate preview',exact:true}).click();
  await expect(panel.getByRole('status')).toContainText('1 descriptions to repair');
  await panel.getByRole('button',{name:'Import 0 tasks / repair 1 descriptions',exact:true}).click();
  await expect(panel.getByRole('status')).toContainText('1 descriptions repaired');
  const verifyDb=postgres(E2E_DATABASE_URL,{max:1});
  try{
    const tasks=await verifyDb`select i.description,s.external_id from peregrine.issues i join peregrine.clickup_import_tasks s on s.issue_id=i.id where s.team_id=${teamId} and s.external_id like ${'%'+suffix}`;
    expect(tasks).toHaveLength(4);
    expect(tasks.find(row=>row.external_id===sourceRoot.externalId)!.description).toBe(sanitizeDescriptionHtml(importedDescriptionHtml(sourceRoot)));
    expect(tasks.find(row=>row.external_id===sourceChild.externalId)!.description).toContain('Manual edit');
  }finally{await verifyDb.end();}
  const descriptionSaves: string[]=[];
  page.on('request',request=>{if(request.method()==='POST'&&request.postData()?.includes('"description"'))descriptionSaves.push(request.postData()!);});
  await page.goto(`/acme/team/${teamId}/issues`);await taskRow(page,`Import root ${suffix}`).click();
  const detail=page.getByRole('dialog',{name:`Import root ${suffix}`});
  await expect(detail.getByRole('link',{name:'Specification',exact:true})).toHaveAttribute('href','https://example.sharepoint.com/spec');
  const editor=detail.getByLabel('Task description',{exact:true});
  // The first list is the task's own; the import notes add a second list after a divider.
  const ownList=editor.locator('ul').first().locator(':scope > li');
  await expect(ownList).toHaveCount(2);
  await expect(editor.locator('hr')).toHaveCount(1);
  await expect(editor.getByRole('link',{name:'https://example.sharepoint.com/spec'})).toHaveAttribute('href','https://example.sharepoint.com/spec');
  await expect(editor).not.toContainText('\\n');
  await page.waitForLoadState('networkidle');expect(descriptionSaves).toHaveLength(0);
  await editor.click();await editor.press('Control+End');await editor.press('End');await editor.pressSequentially(' Updated');
  await expect(editor).toContainText('Updated');
  await detail.getByRole('heading',{name:'Description',exact:true}).click();
  const savedDb=postgres(E2E_DATABASE_URL,{max:1});
  try {await expect.poll(async()=>{const [task]=await savedDb`select i.description from peregrine.issues i join peregrine.clickup_import_tasks s on s.issue_id=i.id where s.team_id=${teamId} and s.external_id=${sourceRoot.externalId}`;return task.description;}).toContain('Updated');}finally{await savedDb.end();}
  await page.waitForLoadState('networkidle');await page.reload();await taskRow(page,`Import root ${suffix}`).click();
  await expect(ownList).toHaveCount(2);await expect(editor).toContainText('Updated');
  await page.waitForLoadState('networkidle');expect(descriptionSaves).toHaveLength(1);
  const check=detail.getByRole('checkbox',{name:'Review: Check implementation',exact:true});
  const checklistSaved=page.waitForResponse(response=>response.request().method()==='POST'&&response.url()===page.url());
  await check.click();await checklistSaved;
  await expect(check).toBeChecked();await page.waitForLoadState('networkidle');await page.reload();await taskRow(page,`Import root ${suffix}`).click();await expect(check).toBeChecked();
  await expect(detail.getByText('Original source comment',{exact:false})).toBeVisible();
  // A regular team member cannot replay an administrator's import action.
  const memberEmail=`import-member-${suffix}@example.com`;const db=postgres(E2E_DATABASE_URL,{max:1});
  try{
    const [member]=await db`insert into peregrine.users(email,email_hash,name,password_hash,email_verified_at) select ${encryptEmail(memberEmail)},${emailHash(memberEmail)},'Import Member',password_hash,now() from peregrine.users where email_hash=${emailHash(MAYA.email)} returning id`;
    const [team]=await db`select workspace_id from peregrine.teams where id=${teamId}`;
    await db`insert into peregrine.workspace_members(workspace_id,user_id,role) values(${team.workspace_id},${member.id},'Member')`;
    await db`insert into peregrine.team_members(team_id,user_id,role) values(${teamId},${member.id},'Member')`;
  }finally{await db.end();}
  const context=await browser.newContext({baseURL,storageState:{cookies:[],origins:[]}});
  try{
    const memberPage=await context.newPage();await memberPage.goto('/login');await memberPage.getByLabel('Email',{exact:true}).fill(memberEmail);await memberPage.getByLabel('Password',{exact:true}).fill(MAYA.password);await memberPage.getByRole('button',{name:'Log in',exact:true}).click();await memberPage.waitForURL(/\/team\/.+\/issues/);
    const response=await context.request.post(validationRequest.url(),{headers:{'Next-Action':validationRequest.headers()['next-action'],'Content-Type':validationRequest.headers()['content-type']},data:validationRequest.postData()!});
    expect(await response.text()).toContain('Only administrators');
  }finally{await context.close();}
});
test('invalid dates block preview until omission is explicitly chosen',async({page})=>{
  await openView(page,'Settings');const panel=page.getByRole('region',{name:'ClickUp import'});
  await panel.getByLabel('ClickUp CSV file').setInputFiles({name:'bad-date.csv',mimeType:'text/csv',buffer:Buffer.from('Task ID;Task Name;Due Date\na;Bad date;1.77819E+12')});
  await expect(panel.getByRole('button',{name:'Validate preview',exact:true})).toBeDisabled();
  await expect(panel.getByText('Due Date: invalid or ambiguous date.',{exact:true})).toBeVisible();
  await panel.getByRole('checkbox',{name:/Omit invalid dates/}).check();
  await expect(panel.getByRole('button',{name:'Validate preview',exact:true})).toBeEnabled();
});
