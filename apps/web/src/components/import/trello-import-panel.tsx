"use client";
import { useMemo, useState } from "react";
import { trelloImportAction } from "@/actions/import-actions";
import { cardDescriptionHtml, labelGroups, MAX_DESCRIPTION_LENGTH, MAX_TRELLO_BYTES, parseTrelloBoard, suggestMember, suggestStatus, TRELLO_TIMEZONES, type TrelloImportInput, type TrelloOptions, type TrelloStatusType } from "@/lib/import/trello";
import { useWorkspaceStore } from "@/stores/workspace-store";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { Input } from "@/components/ui/input";
import { Panel } from "@/components/ui/page";

type Result = NonNullable<Awaited<ReturnType<typeof trelloImportAction>>["result"]>;
type StatusType = TrelloStatusType;
const CATEGORIES: { value: StatusType; label: string }[] = [
  { value: "backlog", label: "Backlog" }, { value: "started", label: "In progress" },
  { value: "completed", label: "Completed" }, { value: "cancelled", label: "Cancelled" },
];

export function TrelloImportPanel() {
  const teams = useWorkspaceStore(s => s.teams), statuses = useWorkspaceStore(s => s.statuses), users = useWorkspaceStore(s => s.users);
  const memberships = useWorkspaceStore(s => s.teamMembers), projects = useWorkspaceStore(s => s.projects), sprints = useWorkspaceStore(s => s.cycles);
  const allLabels = useWorkspaceStore(s => s.labels), workspace = useWorkspaceStore(s => s.workspace);
  const activeTeams = teams.filter(team => !team.archived);
  const [teamId, setTeamId] = useState(activeTeams[0]?.id ?? "");
  const [file, setFile] = useState<File | null>(null), [text, setText] = useState(""), [fileKey, setFileKey] = useState(0);
  const [options, setOptions] = useState<TrelloOptions>({ timezone: "Asia/Jakarta", includeArchived: false, omitInvalidDates: false });
  const [projectChoice, setProjectChoice] = useState("board"), [sprintId, setSprintId] = useState("");
  const [listChoice, setListChoice] = useState<Record<string, string>>({});
  const [newStatus, setNewStatus] = useState<Record<string, { name?: string; type?: StatusType | "" }>>({});
  const [memberChoice, setMemberChoice] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [validation, setValidation] = useState<{ signature: string; result: Result } | null>(null);
  const [completed, setCompleted] = useState<Result | null>(null);

  const parsed = useMemo(() => {
    if (!text) return { board: null, error: "" };
    try { return { board: parseTrelloBoard(text, options), error: "" }; }
    catch (e) { return { board: null, error: e instanceof Error ? e.message : "The Trello export cannot be read." }; }
  }, [text, options]);
  const board = parsed.board;

  const teamStatuses = statuses.filter(status => status.teamId === teamId && status.workflowScope !== "epic");
  const memberIds = new Set(memberships.filter(member => member.teamId === teamId).map(member => member.userId));
  const teamUsers = users.filter(user => memberIds.has(user.id));
  const teamProjects = projects.filter(project => project.teamId === teamId);
  const teamLabels = allLabels.filter(label => label.teamId === teamId);
  const included = board?.cards.filter(card => card.included) ?? [];
  const mappedLists = board?.lists.filter(list => list.cards > 0) ?? [];

  const listMap: TrelloImportInput["listMap"] = {};
  const missingLists: string[] = [];
  for (const list of mappedLists) {
    const choice = listChoice[list.id] ?? suggestStatus(list, teamStatuses);
    if (choice === "new") {
      const name = (newStatus[list.id]?.name ?? list.name).trim(), type = newStatus[list.id]?.type ?? "";
      if (name && type) listMap[list.id] = { name, type }; else missingLists.push(list.name);
    } else if (choice) listMap[list.id] = { statusId: choice };
    else missingLists.push(list.name);
  }
  const memberMap: Record<string, string> = {};
  for (const member of board?.members ?? []) memberMap[member.id] = memberChoice[member.id] ?? suggestMember(member, teamUsers);
  const cardMembers = new Set(included.flatMap(card => card.memberIds));
  const visibleMembers = board?.members.filter(member => cardMembers.has(member.id)) ?? [];

  const boardMatches = board ? teamProjects.filter(project => project.name.trim().toLowerCase() === board.name.toLowerCase()) : [];
  const ambiguousProject = projectChoice === "board" && boardMatches.length > 1;
  const groups = board ? labelGroups(board) : [];
  const labelNotes = groups.flatMap(group => {
    const notes: string[] = [];
    if (group.sourceIds.length > 1) notes.push(`${group.sourceIds.length} Trello labels merge into “${group.name}”.`);
    if (teamLabels.some(label => label.name.trim().toLowerCase() === group.key)) notes.push(`“${group.name}” uses the team's existing label.`);
    return notes;
  });
  // The server repeats this check on the sanitized form, which is slightly longer.
  const tooLong = new Set(board ? included.filter(card => cardDescriptionHtml(card, board, memberMap).length > MAX_DESCRIPTION_LENGTH).map(card => card.externalId) : []);
  const cardErrors = included.filter(card => card.errors.length || tooLong.has(card.externalId));

  const request: TrelloImportInput = {
    teamId, project: projectChoice === "board" ? { mode: "board" } : { mode: "existing", projectId: projectChoice },
    sprintId, ...options, listMap, memberMap,
  };
  const signature = JSON.stringify({ fileKey, request });
  const current = validation?.signature === signature ? validation.result : null;
  const blocked = !board || !teamId || !included.length || !!cardErrors.length || !!missingLists.length || ambiguousProject;

  function resetMappings() { setListChoice({}); setNewStatus({}); setMemberChoice({}); setProjectChoice("board"); setSprintId(""); }
  async function run(dryRun: boolean) {
    if (!file) return;
    setBusy(true); setError("");
    try {
      const form = new FormData();
      form.set("file", file);
      form.set("options", JSON.stringify(request));
      const response = await trelloImportAction(form, dryRun);
      if (response.error) setError(response.error);
      else if (response.result) {
        if (dryRun) { setValidation({ signature, result: response.result }); setCompleted(null); }
        else { setCompleted(response.result); setValidation(null); }
      }
    } catch {
      setError("Import request failed. The file may be too large, or your session expired. Validate again before retrying; already imported cards are skipped.");
    } finally { setBusy(false); }
  }
  const statusLabel = (listId: string) => {
    const target = listMap[listId];
    if (!target) return "Not mapped";
    return "statusId" in target ? teamStatuses.find(s => s.id === target.statusId)?.name ?? "—" : `New: ${target.name}`;
  };
  const duplicate = (id: string) => current?.duplicates.includes(id);

  return <Panel className="space-y-5 p-4 sm:p-5" aria-label="Trello import">
    <div>
      <h3 className="text-base font-semibold">Import a board from Trello</h3>
      <p className="mt-1 text-sm text-muted-foreground">Upload one Trello board JSON export, map lists and people, then validate before importing. Administrators only. Up to 2 MB / 500 cards including archived cards. Previously imported cards are skipped and never updated.</p>
    </div>
    <fieldset disabled={busy} className="space-y-4 disabled:opacity-60">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-sm">Destination team<NativeSelect aria-label="Trello destination team" value={teamId} onChange={e => { setTeamId(e.target.value); resetMappings(); setCompleted(null); }}>{activeTeams.map(team => <option key={team.id} value={team.id}>{team.name}</option>)}</NativeSelect></label>
        <label className="space-y-1 text-sm">Trello board JSON<Input aria-label="Trello JSON file" type="file" accept=".json,application/json" onChange={async e => {
          const chosen = e.target.files?.[0] ?? null;
          setFile(null); setText(""); setFileKey(key => key + 1); setValidation(null); setCompleted(null); setError(""); resetMappings();
          if (!chosen) return;
          if (chosen.size > MAX_TRELLO_BYTES) { setError("The Trello export must be at most 2 MB."); return; }
          try { setText(await chosen.text()); setFile(chosen); } catch { setError("The file could not be read."); }
        }} /></label>
      </div>
      {board && <>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-sm">Project<NativeSelect aria-label="Trello import project" value={projectChoice} onChange={e => setProjectChoice(e.target.value)}>
            <option value="board">{boardMatches.length === 1 ? `Use existing “${boardMatches[0].name}” (matches board name)` : boardMatches.length ? `Match board name “${board.name}” — choose below` : `Create project “${board.name}”`}</option>
            {teamProjects.map(project => <option key={project.id} value={project.id}>{project.name}</option>)}
          </NativeSelect></label>
          <label className="space-y-1 text-sm">Sprint<NativeSelect aria-label="Trello import sprint" value={sprintId} onChange={e => setSprintId(e.target.value)}><option value="">No sprint</option>{sprints.filter(s => s.teamId === teamId).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</NativeSelect></label>
        </div>
        {ambiguousProject && <p role="alert" className="text-sm text-destructive">Several projects are named “{board.name}”. Choose the destination project.</p>}
      </>}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-sm">Timezone for start and due dates<NativeSelect aria-label="Trello import timezone" value={options.timezone} onChange={e => setOptions({ ...options, timezone: e.target.value })}>{TRELLO_TIMEZONES.map(zone => <option key={zone}>{zone}</option>)}</NativeSelect></label>
        <div className="space-y-2 pt-1 text-sm">
          <label className="flex items-start gap-2"><input type="checkbox" checked={options.includeArchived} onChange={e => { setOptions({ ...options, includeArchived: e.target.checked }); }} />Include archived cards (their archived state is kept in the import details; their lists must be mapped explicitly).</label>
          <label className="flex items-start gap-2"><input type="checkbox" checked={options.omitInvalidDates} onChange={e => setOptions({ ...options, omitInvalidDates: e.target.checked })} />Omit invalid dates instead of blocking the import (warnings remain visible).</label>
        </div>
      </div>
      {!!mappedLists.length && <div className="space-y-2">
        <h4 className="text-sm font-semibold">List → status mapping</h4>
        <p className="text-xs text-muted-foreground">Each list’s status comes only from this mapping. Unique name matches are suggested; choose the rest, or create a new status and pick its category. Trello’s due-complete flag does not change the status.</p>
        {mappedLists.map(list => {
          const choice = listChoice[list.id] ?? suggestStatus(list, teamStatuses);
          return <div key={list.id} className="grid items-start gap-2 text-sm sm:grid-cols-2">
            <span>{list.name}{list.archived && " (archived list)"} — {list.cards} card{list.cards === 1 ? "" : "s"}{list.archivedCards ? `, ${list.archivedCards} archived` : ""}</span>
            <div className="space-y-2">
              <NativeSelect aria-label={`Map list ${list.name} (${list.id})`} value={choice} onChange={e => setListChoice({ ...listChoice, [list.id]: e.target.value })}>
                <option value="">Choose a status…</option>
                {teamStatuses.map(status => <option key={status.id} value={status.id}>{status.name}</option>)}
                <option value="new">Create a new status…</option>
              </NativeSelect>
              {choice === "new" && <div className="grid gap-2 sm:grid-cols-2">
                <Input aria-label={`New status name for ${list.name} (${list.id})`} value={newStatus[list.id]?.name ?? list.name} maxLength={100} onChange={e => setNewStatus({ ...newStatus, [list.id]: { ...newStatus[list.id], name: e.target.value } })} />
                <NativeSelect aria-label={`New status category for ${list.name} (${list.id})`} value={newStatus[list.id]?.type ?? ""} onChange={e => setNewStatus({ ...newStatus, [list.id]: { ...newStatus[list.id], type: e.target.value as StatusType | "" } })}>
                  <option value="">Choose a category…</option>
                  {CATEGORIES.map(category => <option key={category.value} value={category.value}>{category.label}</option>)}
                </NativeSelect>
              </div>}
            </div>
          </div>;
        })}
      </div>}
      {!!visibleMembers.length && <div className="space-y-2">
        <h4 className="text-sm font-semibold">Member mapping</h4>
        <p className="text-xs text-muted-foreground">Only unique, exact name or email matches are selected automatically. Unmatched members stay unassigned and are listed in each task’s import details. No accounts are created and no assignment notifications are sent.</p>
        {visibleMembers.map(member => <label key={member.id} className="grid items-center gap-2 text-sm sm:grid-cols-2">
          <span>{member.fullName || member.username}{member.username && ` (@${member.username})`}{!memberMap[member.id] && " — unassigned"}</span>
          <NativeSelect aria-label={`Map member ${member.fullName || member.username}`} value={memberMap[member.id]} onChange={e => setMemberChoice({ ...memberChoice, [member.id]: e.target.value })}>
            <option value="">Leave unassigned</option>
            {teamUsers.map(user => <option key={user.id} value={user.id}>{user.name} ({user.email})</option>)}
          </NativeSelect>
        </label>)}
      </div>}
    </fieldset>
    {(error || parsed.error) && <p role="alert" className="text-sm text-destructive">{error || parsed.error}</p>}
    {board && <>
      <p className="text-sm">{file?.name}: board “{board.name}” — {included.length} card{included.length === 1 ? "" : "s"} to import{board.cards.length > included.length ? `, ${board.cards.length - included.length} archived card(s) excluded` : ""}. Descriptions keep their formatting; checklists keep their order and completion; comments are added under your account with the original Trello author noted. Attachment files are not copied: document links are attached, and other attachments are listed in each task’s import details.</p>
      {!!board.warnings.length && <ul className="list-disc pl-5 text-sm">{board.warnings.map(warning => <li key={warning}>{warning}</li>)}</ul>}
      {!!labelNotes.length && <ul className="list-disc pl-5 text-sm">{labelNotes.map(note => <li key={note}>{note}</li>)}</ul>}
      {!!missingLists.length && <p className="text-sm text-destructive">Map every list before validating: {missingLists.join(", ")}.</p>}
      <div className="max-h-96 overflow-auto rounded-lg border"><table className="w-full min-w-[720px] text-left text-xs">
        <caption className="sr-only">Trello import preview</caption>
        <thead><tr className="border-b"><th className="p-2">Card</th><th className="p-2">List → status</th><th className="p-2">Start / Due</th><th className="p-2">Review</th></tr></thead>
        <tbody>{board.cards.map(card => <tr key={card.externalId} className={`border-b align-top ${card.included ? "" : "text-muted-foreground"}`}>
          <td className="max-w-60 p-2"><strong>{card.title || "(untitled)"}</strong><br />{card.idShort !== null && `#${card.idShort} · `}{card.archived ? "Archived" : "Open"}{!card.included && " — excluded"}</td>
          <td className="p-2">{card.listName}<br />→ {card.included ? statusLabel(card.listId) : "—"}</td>
          <td className="whitespace-nowrap p-2">{card.start ?? "—"}<br />{card.due ?? "—"}</td>
          <td className="max-w-80 p-2">
            {card.included && duplicate(card.externalId) && <p>Already imported — skipped</p>}
            {card.included && card.errors.map((message, i) => <p key={`e${i}`} className="text-destructive">{message}</p>)}
            {card.included && tooLong.has(card.externalId) && <p className="text-destructive">Description exceeds 50,000 characters with import details.</p>}
            {card.included && card.warnings.map((message, i) => <p key={i}>{message}</p>)}
            {card.included && <p className="text-muted-foreground">{[card.checklists.length && `${card.checklists.length} checklist item(s)`, card.comments.length && `${card.comments.length} comment(s)`, card.documents.length && `${card.documents.length} document link(s)`, card.attachments.length && `${card.attachments.length} attachment reference(s)`].filter(Boolean).join(" · ")}</p>}
          </td>
        </tr>)}</tbody>
      </table></div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" disabled={busy || blocked} onClick={() => run(true)}>{busy ? "Working…" : "Validate Trello preview"}</Button>
        <Button type="button" disabled={busy || blocked || !current || !current.imported} onClick={() => run(false)}>Import {current?.imported ?? 0} Trello cards</Button>
      </div>
      {current && <p role="status" className="text-sm">Ready: {current.imported} new tasks; {current.skipped} duplicates skipped; {current.excluded} archived cards excluded; {current.checklists} checklist items; {current.comments} comments; {current.documents} document links; {current.attachments} attachment references; {current.warnings} warnings. Project: {current.project.create ? `create “${current.project.name}”` : `“${current.project.name}”`}.{!!current.statusesToCreate.length && ` New statuses: ${current.statusesToCreate.join(", ")}.`}{!!current.labelsToCreate.length && ` New labels: ${current.labelsToCreate.join(", ")}.`} Changing the file or any option requires validating again. The import is saved atomically.</p>}
      {validation && !current && <p className="text-sm text-muted-foreground">Options changed since validation. Validate again to import.</p>}
    </>}
    {completed && <div role="status" className="space-y-2 rounded-lg border p-3 text-sm">
      <p>Trello import complete: {completed.imported} tasks imported, {completed.skipped} duplicates skipped; {completed.checklists} checklist items, {completed.comments} comments, {completed.documents} document links, {completed.attachments} attachment references.</p>
      <Button asChild variant="outline"><a href={`/${workspace.slug}/team/${teamId}/issues`}>Open imported tasks</a></Button>
    </div>}
  </Panel>;
}
