"use client";
import { useMemo, useState } from "react";
import { clickUpImportAction } from "@/actions/import-actions";
import { MAX_IMPORT_BYTES, previewClickUp, type DateOptions } from "@/lib/import/clickup";
import { useWorkspaceStore } from "@/stores/workspace-store";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { Input } from "@/components/ui/input";
import { Panel } from "@/components/ui/page";
type Validation = NonNullable<Awaited<ReturnType<typeof clickUpImportAction>>["result"]>;
export function ClickUpImportPanel() {
  const teams = useWorkspaceStore(s=>s.teams), statuses = useWorkspaceStore(s=>s.statuses), users = useWorkspaceStore(s=>s.users), memberships = useWorkspaceStore(s=>s.teamMembers), projects = useWorkspaceStore(s=>s.projects), sprints = useWorkspaceStore(s=>s.cycles), workspace = useWorkspaceStore(s=>s.workspace);
  const [teamId,setTeamId] = useState(teams.find(team=>!team.archived)?.id ?? "");
  const [repairDescriptions,setRepairDescriptions] = useState(false);
  const [csv,setCsv] = useState(""); const [fileName,setFileName] = useState("");
  const [dates,setDates] = useState<DateOptions>({dateOrder:"MDY",timezone:"Asia/Jakarta",omitInvalidDates:false});
  const [statusMap,setStatusMap] = useState<Record<string,string>>({}), [assigneeMap,setAssigneeMap] = useState<Record<string,string>>({});
  const [projectId,setProjectId] = useState("lists"), [sprintId,setSprintId] = useState("");
  const [busy,setBusy] = useState(false), [error,setError] = useState("");
  const [validation,setValidation] = useState<{signature:string;result:Validation}|null>(null);
  const [completed,setCompleted] = useState<Validation|null>(null);
  const parsed = useMemo(()=>{try{return {rows:csv ? previewClickUp(csv,dates):[],error:""};}catch(e){return {rows:[],error:e instanceof Error?e.message:"Cannot read CSV."};}},[csv,dates]);
  const teamStatuses=statuses.filter(status=>status.teamId===teamId&&status.workflowScope!=="epic");
  const memberIds=new Set(memberships.filter(member=>member.teamId===teamId).map(member=>member.userId));
  const teamUsers=users.filter(user=>memberIds.has(user.id));
  const names=[...new Set(parsed.rows.flatMap(row=>row.assignees))];
  const sourceStatuses=[...new Set(parsed.rows.map(row=>row.status))];
  const effectiveStatuses=Object.fromEntries(sourceStatuses.map(name=>[name,statusMap[name]??teamStatuses.find(status=>status.name.toLowerCase()===name.toLowerCase())?.id??"new:started"]));
  const effectiveAssignees=Object.fromEntries(names.map(name=>{
    const matches=teamUsers.filter(user=>user.name.toLowerCase()===name.toLowerCase()||user.email.toLowerCase()===name.toLowerCase());
    return [name,assigneeMap[name]??(matches.length===1?matches[0].id:"")];
  }));
  const input={teamId,csv,repairDescriptions,...dates,projectId,sprintId,statusMap:effectiveStatuses,assigneeMap:effectiveAssignees};
  const signature=JSON.stringify(input);
  const current=validation?.signature===signature ? validation.result:null;
  const errors=parsed.rows.flatMap(row=>row.errors);
  async function run(dryRun:boolean) {
    setBusy(true);setError("");
    try {
      const response=await clickUpImportAction(input,dryRun);
      if(response.error) setError(response.error);
      else if(response.result) {
        if(dryRun){setValidation({signature,result:response.result});setCompleted(null);}
        else {setCompleted(response.result);setValidation(null);}
      }
    }catch{setError("Import request failed. The file may be too large, or your session expired. Retry preview to check for already imported tasks before retrying.");}
    finally{setBusy(false);}
  }
  return <Panel className="space-y-5 p-4 sm:p-5" aria-label="ClickUp import">
    <div><h3 className="text-base font-semibold">Import tasks from ClickUp</h3><p className="mt-1 text-sm text-muted-foreground">Upload a ClickUp CSV, map statuses and people, then validate before importing. Administrators only. Up to 500 KB / 500 tasks. Duplicates are skipped. You can optionally repair unchanged descriptions from an earlier import.</p></div>
    <fieldset disabled={busy} className="space-y-4 disabled:opacity-60">
      <div className="grid gap-3 sm:grid-cols-2"><label className="space-y-1 text-sm">Destination team<NativeSelect aria-label="Import destination team" value={teamId} onChange={e=>{setTeamId(e.target.value);setStatusMap({});setAssigneeMap({});setProjectId("lists");setSprintId("");setCompleted(null);}}>{teams.filter(team=>!team.archived).map(team=><option key={team.id} value={team.id}>{team.name}</option>)}</NativeSelect></label>
      <label className="space-y-1 text-sm">ClickUp CSV<Input aria-label="ClickUp CSV file" type="file" accept=".csv,text/csv" onChange={async e=>{
        const file=e.target.files?.[0];setCsv("");setValidation(null);setCompleted(null);setError("");setStatusMap({});setAssigneeMap({});
        if(!file)return;setFileName(file.name);
        if(file.size>MAX_IMPORT_BYTES){setError("CSV must be at most 500 KB.");return;}
        try{setCsv(await file.text());}catch{setError("The file could not be read.");}
      }}/></label></div>
      <div className="grid gap-3 sm:grid-cols-2"><label className="space-y-1 text-sm">Project<NativeSelect aria-label="Import project" value={projectId} onChange={e=>setProjectId(e.target.value)}><option value="">No project</option><option value="lists">Create / match projects from List Name</option>{projects.filter(p=>p.teamId===teamId).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</NativeSelect></label>
      <label className="space-y-1 text-sm">Sprint<NativeSelect aria-label="Import sprint" value={sprintId} onChange={e=>setSprintId(e.target.value)}><option value="">No sprint</option>{sprints.filter(s=>s.teamId===teamId).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</NativeSelect></label></div>
      <div className="grid gap-3 sm:grid-cols-2"><label className="space-y-1 text-sm">Date format<NativeSelect aria-label="Import date format" value={dates.dateOrder} onChange={e=>setDates({...dates,dateOrder:e.target.value as DateOptions["dateOrder"]})}><option value="MDY">M/D/YYYY — ClickUp default</option><option value="DMY">D/M/YYYY — edited spreadsheet</option></NativeSelect></label>
      <label className="space-y-1 text-sm">Timezone for numeric / ISO timestamps<NativeSelect aria-label="Import timezone" value={dates.timezone} onChange={e=>setDates({...dates,timezone:e.target.value})}>{["Asia/Jakarta","Asia/Makassar","Asia/Jayapura","UTC"].map(zone=><option key={zone}>{zone}</option>)}</NativeSelect></label></div>
      <p className="text-xs text-muted-foreground">Readable date columns take priority. Their written calendar day is preserved, including GMT+7 dates. Date-only fields stay date-only; exact creation timestamps require an explicit offset. Rounded scientific-notation timestamps are rejected when no readable date is available. You can also use YYYY-MM-DD without editing the original export.</p>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={dates.omitInvalidDates} onChange={e=>setDates({...dates,omitInvalidDates:e.target.checked})}/>Omit invalid dates instead of blocking the import (warnings remain visible).</label>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={repairDescriptions} onChange={e=>setRepairDescriptions(e.target.checked)}/>Repair description formatting on previously imported tasks. Only descriptions still matching the original import are updated; your edits are preserved.</label>
      {!!sourceStatuses.length&&<div className="space-y-2"><h4 className="text-sm font-semibold">Status mapping</h4>{sourceStatuses.map(name=><label key={name} className="grid items-center gap-2 text-sm sm:grid-cols-2"><span>{name}</span><NativeSelect aria-label={`Map status ${name}`} value={effectiveStatuses[name]} onChange={e=>setStatusMap({...statusMap,[name]:e.target.value})}>{teamStatuses.map(status=><option key={status.id} value={status.id}>{status.name}</option>)}{!teamStatuses.some(s=>s.name.toLowerCase()===name.toLowerCase())&&<><option value="new:started">Create “{name}” — In progress</option><option value="new:backlog">Create “{name}” — Backlog</option><option value="new:completed">Create “{name}” — Completed</option><option value="new:cancelled">Create “{name}” — Cancelled</option></>}</NativeSelect></label>)}</div>}
      {!!names.length&&<div className="space-y-2"><h4 className="text-sm font-semibold">Assignee mapping</h4><p className="text-xs text-muted-foreground">Only exact, unique matches are selected automatically. Unmatched people remain unassigned; original names are kept in source notes. Add people to the team before mapping them.</p>{names.map(name=><label key={name} className="grid items-center gap-2 text-sm sm:grid-cols-2"><span>{name}{!effectiveAssignees[name]&&" — unmatched / unassigned"}</span><NativeSelect aria-label={`Map assignee ${name}`} value={effectiveAssignees[name]} onChange={e=>setAssigneeMap({...assigneeMap,[name]:e.target.value})}><option value="">Leave unassigned</option>{teamUsers.map(user=><option key={user.id} value={user.id}>{user.name} ({user.email})</option>)}</NativeSelect></label>)}</div>}
    </fieldset>
    {(error||parsed.error)&&<p role="alert" className="text-sm text-destructive">{error||parsed.error}</p>}
    {!!parsed.rows.length&&<><p className="text-sm">{fileName}: {parsed.rows.length} tasks. Titles → titles; content → descriptions; tags → labels; numeric priorities → priorities. Nested tasks are flattened; missing ancestors become top-level tasks. Comments are attributed to the importing account with an explicit source note. Checklist items start unchecked because this export has no completion state. Source IDs and links are retained; binary files and time tracking are skipped.</p>
    <div className="max-h-96 overflow-auto rounded-lg border"><table className="w-full min-w-[660px] text-left text-xs"><caption className="sr-only">ClickUp import preview</caption><thead><tr className="border-b"><th className="p-2">Task</th><th>Parent after flattening</th><th>Start / Due</th><th className="p-2">Review</th></tr></thead><tbody>{parsed.rows.map((row,index)=><tr key={index} className="border-b align-top"><td className="max-w-60 p-2"><strong>{row.title}</strong><br/>{row.externalId}</td><td className="p-2">{row.flatParent??"Top-level"}</td><td className="whitespace-nowrap p-2">{row.start??"—"}<br/>{row.due??"—"}</td><td className="max-w-80 p-2">{current?.rows.find(r=>r.externalId===row.externalId)?.duplicate&&<p>{current?.rows.find(r=>r.externalId===row.externalId)?.repairable ? "Already imported — repair description" : "Already imported — skip"}</p>}{row.errors.map((message,i)=><p key={`e${i}`} className="text-destructive">{message}</p>)}{row.warnings.map((message,i)=><p key={i}>{message}</p>)}{!!row.ignoredFiles&&<p>{row.ignoredFiles} file attachment(s) skipped</p>}{!!row.documents.length&&<p>{row.documents.length} document link(s)</p>}</td></tr>)}</tbody></table></div>
    <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" disabled={busy||!!errors.length||!!parsed.error||!teamId} onClick={()=>run(true)}>{busy?"Working…":"Validate preview"}</Button><Button type="button" disabled={busy||!current||!(current.imported+current.repaired)||!!errors.length} onClick={()=>run(false)}>{current?.repaired ? `Import ${current.imported} tasks / repair ${current.repaired} descriptions` : `Import ${current?.imported??0} tasks`}</Button></div>
    {current&&<p role="status" className="text-sm">Ready: {current.imported} new tasks; {current.skipped} duplicates skipped; {current.repaired} descriptions to repair; {current.checklists} checklist items; {current.comments} comments; {current.documents} document links; {current.ignoredFiles} files ignored. Review warnings above before importing. Imports are saved atomically and do not send bulk assignment notifications.</p>}</>}
    {completed&&<div role="status" className="space-y-2 rounded-lg border p-3 text-sm"><p>Import complete: {completed.imported} tasks imported, {completed.skipped} duplicates skipped; {completed.repaired} descriptions repaired; {completed.checklists} checklist items, {completed.comments} comments, {completed.documents} document links. {completed.ignoredFiles} files ignored.</p><Button asChild variant="outline"><a href={`/${workspace.slug}/team/${teamId}/issues`}>Open imported tasks</a></Button></div>}
  </Panel>;
}
