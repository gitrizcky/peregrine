import { test, expect, type APIRequestContext } from "@playwright/test";
import postgres from "postgres";
import { randomUUID } from "node:crypto";
import { E2E_DATABASE_URL, MAYA } from "../env";

test.describe("mobile API", () => {
  test.describe.configure({ mode: "serial" });
  const sql = postgres(E2E_DATABASE_URL, { max: 2 });
  let token: string,
    userId: string,
    teamId: string,
    workspaceId: string,
    statusId: string,
    colleagueId: string;
  let foreignWorkspace: string,
    foreignTeam: string,
    foreignStatus: string,
    taskId: string;
  const createdIds: string[] = [];
  const headers = () => ({ Authorization: `Bearer ${token}` });
  async function create(
    request: APIRequestContext,
    input: Record<string, unknown>,
    key = randomUUID(),
  ) {
    return request.post("/api/v1/tasks", {
      headers: { ...headers(), "Idempotency-Key": key },
      data: {
        teamId,
        statusId,
        title: "Mobile integration task",
        priority: "Medium",
        ...input,
      },
    });
  }
  test.beforeAll(async ({ request }) => {
    const response = await request.post("/api/v1/auth/login", { data: MAYA });
    expect(response.ok()).toBeTruthy();
    const session = await response.json();
    token = session.token;
    userId = session.user.id;
    const [team] =
      await sql`select t.id, t.workspace_id from peregrine.teams t join peregrine.workspace_members m on m.workspace_id = t.workspace_id where m.user_id = ${userId} and not t.archived order by t.name limit 1`;
    teamId = team.id;
    workspaceId = team.workspace_id;
    const [status] =
      await sql`select id from peregrine.statuses where team_id = ${teamId} order by position limit 1`;
    statusId = status.id;
    const [colleague] =
      await sql`select user_id from peregrine.workspace_members where workspace_id = ${workspaceId} and user_id != ${userId} limit 1`;
    colleagueId = colleague.user_id;
    foreignWorkspace = randomUUID();
    foreignTeam = randomUUID();
    foreignStatus = randomUUID();
    await sql`insert into peregrine.workspaces (id, name, slug, created_by) values (${foreignWorkspace}, 'Private mobile test', ${"mobile-" + foreignWorkspace}, ${colleagueId})`;
    await sql`insert into peregrine.workspace_members (workspace_id, user_id, role) values (${foreignWorkspace}, ${colleagueId}, 'Admin')`;
    await sql`insert into peregrine.teams (id, workspace_id, name, identifier) values (${foreignTeam}, ${foreignWorkspace}, 'Private team', 'PRIV')`;
    await sql`insert into peregrine.statuses (id, team_id, name, color, type, position) values (${foreignStatus}, ${foreignTeam}, 'Backlog', '#888888', 'backlog', 0)`;
  });
  test.afterAll(async () => {
    if (createdIds.length)
      await sql`delete from peregrine.issues where id in ${sql(createdIds)}`;
    if (foreignStatus)
      await sql`delete from peregrine.statuses where id = ${foreignStatus}`;
    if (foreignTeam)
      await sql`delete from peregrine.teams where id = ${foreignTeam}`;
    if (foreignWorkspace) {
      await sql`delete from peregrine.workspace_members where workspace_id = ${foreignWorkspace}`;
      await sql`delete from peregrine.workspaces where id = ${foreignWorkspace}`;
    }
    await sql.end();
  });
  test("requires bearer auth and never exposes password hashes", async ({
    request,
  }) => {
    expect((await request.get("/api/v1/workspaces")).status()).toBe(401);
    const response = await request.get(`/api/v1/workspaces/${workspaceId}`, {
      headers: headers(),
    });
    expect(response.ok()).toBeTruthy();
    const metadata = await response.json();
    expect(metadata.users.length).toBeGreaterThan(0);
    expect(JSON.stringify(metadata)).not.toContain("passwordHash");
    expect(
      (
        await request.get(`/api/v1/workspaces/${foreignWorkspace}`, {
          headers: headers(),
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await request.get(
          `/api/v1/tasks?workspaceId=${workspaceId}&teamId=${foreignTeam}`,
          { headers: headers() },
        )
      ).status(),
    ).toBe(403);
  });
  test("deduplicates concurrent creates and rejects key reuse", async ({
    request,
  }) => {
    const key = randomUUID();
    const responses = await Promise.all([
      create(request, {}, key),
      create(request, {}, key),
    ]);
    expect(responses.map((r) => r.status())).toEqual([200, 200]);
    const [a, b] = await Promise.all(responses.map((r) => r.json()));
    expect(a.id).toBe(b.id);
    taskId = a.id;
    createdIds.push(a.id);
    expect(
      (await create(request, { title: "Different payload" }, key)).status(),
    ).toBe(409);
    expect(
      (
        await request.post("/api/v1/tasks", {
          headers: headers(),
          data: { teamId, statusId, title: "Missing key", priority: "Low" },
        })
      ).status(),
    ).toBe(400);
  });
  test("validates references, dates, and immutable fields", async ({
    request,
  }) => {
    expect((await create(request, { statusId: foreignStatus })).status()).toBe(
      400,
    );
    expect(
      (
        await create(request, {
          plannedStart: "2026-11-02",
          dueDate: "2026-11-01",
        })
      ).status(),
    ).toBe(400);
    expect((await create(request, { dueDate: "2026-02-30" })).status()).toBe(
      400,
    );
    expect(
      (
        await request.patch(`/api/v1/tasks/${taskId}`, {
          headers: headers(),
          data: { identifier: "FORGED-1" },
        })
      ).status(),
    ).toBe(400);
    expect(
      (
        await request.patch(`/api/v1/tasks/${taskId}`, {
          headers: headers(),
          data: { title: "Updated from Android" },
        })
      ).ok(),
    ).toBeTruthy();
    const [issue] =
      await sql`select title from peregrine.issues where id = ${taskId}`;
    expect(issue.title).toBe("Updated from Android");
    const [history] =
      await sql`select count(*)::int as count from peregrine.reporting_events where entity_id = ${taskId}`;
    expect(history.count).toBeGreaterThan(0);
  });
  test("blocks foreign task and comment access", async ({ request }) => {
    const id = randomUUID();
    createdIds.push(id);
    await sql`insert into peregrine.issues (id, team_id, status_id, title, identifier, sequence_number, created_by) values (${id}, ${foreignTeam}, ${foreignStatus}, 'Private', 'PRIV-1', 1, ${colleagueId})`;
    expect(
      (
        await request.get(`/api/v1/tasks/${id}`, { headers: headers() })
      ).status(),
    ).toBe(403);
    expect(
      (
        await request.patch(`/api/v1/tasks/${id}`, {
          headers: headers(),
          data: { title: "Attack" },
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await request.post(`/api/v1/tasks/${id}/comments`, {
          headers: { ...headers(), "Idempotency-Key": randomUUID() },
          data: { body: "Attack", mentionUserIds: [] },
        })
      ).status(),
    ).toBe(403);
  });
  test("synchronizes assignees and creates only new recipient events", async ({
    request,
  }) => {
    const response = await request.patch(`/api/v1/tasks/${taskId}`, {
      headers: headers(),
      data: { assigneeIds: [colleagueId, userId] },
    });
    expect(response.ok()).toBeTruthy();
    expect((await response.json()).assigneeId).toBe(colleagueId);
    await request.patch(`/api/v1/tasks/${taskId}`, {
      headers: headers(),
      data: { assigneeIds: [colleagueId, userId] },
    });
    const events =
      await sql`select user_id from peregrine.notification_outbox where issue_id = ${taskId} and kind = 'assignment'`;
    expect(events.map((e) => e.user_id)).toEqual([colleagueId]);
    await request.patch(`/api/v1/tasks/${taskId}`, {
      headers: headers(),
      data: { assigneeId: null },
    });
    const [issue] =
      await sql`select assignee_ids from peregrine.issues where id = ${taskId}`;
    expect(issue.assignee_ids).toEqual([]);
  });
  test("uses explicit mention IDs and deduplicates retried comments", async ({
    request,
  }) => {
    const key = randomUUID();
    const data = {
      body: "A teammate is explicitly mentioned",
      mentionUserIds: [colleagueId, colleagueId, userId],
    };
    const endpoint = `/api/v1/tasks/${taskId}/comments`;
    const a = await request.post(endpoint, {
      headers: { ...headers(), "Idempotency-Key": key },
      data,
    });
    const b = await request.post(endpoint, {
      headers: { ...headers(), "Idempotency-Key": key },
      data,
    });
    expect(a.ok()).toBeTruthy();
    expect((await a.json()).id).toBe((await b.json()).id);
    const events =
      await sql`select user_id from peregrine.notification_outbox where issue_id = ${taskId} and kind = 'mention'`;
    expect(events.map((e) => e.user_id)).toEqual([colleagueId]);
    expect(
      (
        await request.post(endpoint, {
          headers: { ...headers(), "Idempotency-Key": randomUUID() },
          data: { body: "Invalid", mentionUserIds: [randomUUID()] },
        })
      ).status(),
    ).toBe(400);
  });
  test("paginates deterministically and searches within the workspace", async ({
    request,
  }) => {
    for (let i = 0; i < 51; i++) {
      const id = randomUUID();
      createdIds.push(id);
      await sql`insert into peregrine.issues (id, team_id, status_id, title, identifier, sequence_number, created_by, assignee_id) values (${id}, ${teamId}, ${statusId}, ${"Mobile page " + i}, ${"MOBILETEST-" + i}, ${900000 + i}, ${userId}, ${userId})`;
    }
    const first = await (
      await request.get(`/api/v1/tasks?workspaceId=${workspaceId}&mine=true`, {
        headers: headers(),
      })
    ).json();
    expect(first.items.length).toBe(50);
    expect(first.nextCursor).toBe("50");
    const second = await (
      await request.get(
        `/api/v1/tasks?workspaceId=${workspaceId}&mine=true&cursor=${first.nextCursor}`,
        { headers: headers() },
      )
    ).json();
    expect(second.items.length).toBeGreaterThan(0);
    const ids = new Set(first.items.map((i: { id: string }) => i.id));
    expect(second.items.some((i: { id: string }) => ids.has(i.id))).toBe(false);
    const search = await (
      await request.get(`/api/v1/search?workspaceId=${workspaceId}&q=PRIV-1`, {
        headers: headers(),
      })
    ).json();
    expect(search.issues).toEqual([]);
    expect(
      (
        await request.get(
          `/api/v1/tasks?workspaceId=${workspaceId}&cursor=-1`,
          { headers: headers() },
        )
      ).status(),
    ).toBe(400);
  });
  test("rate-limits repeated invalid credentials", async ({ request }) => {
    const data = {
      email: `unknown-${randomUUID()}@example.com`,
      password: "wrong",
    };
    for (let i = 0; i < 10; i++)
      expect(
        (await request.post("/api/v1/auth/login", { data })).status(),
      ).toBe(401);
    const response = await request.post("/api/v1/auth/login", { data });
    expect(response.status()).toBe(429);
    expect(response.headers()["retry-after"]).toBe("900");
  });
  test("revokes sessions and unlinks registered devices", async ({
    request,
  }) => {
    expect(
      (
        await request.put("/api/v1/devices", {
          headers: headers(),
          data: { token: "ExpoPushToken[mobile_test_device]" },
        })
      ).ok(),
    ).toBeTruthy();
    expect(
      (
        await request.put("/api/v1/preferences", {
          headers: headers(),
          data: { assignments: false, mentions: true },
        })
      ).ok(),
    ).toBeTruthy();
    expect(
      (await request.get("/api/v1/preferences", { headers: headers() })).ok(),
    ).toBeTruthy();
    expect(
      (await request.post("/api/v1/auth/logout", { headers: headers() })).ok(),
    ).toBeTruthy();
    expect(
      (
        await request.get("/api/v1/workspaces", { headers: headers() })
      ).status(),
    ).toBe(401);
    const rows =
      await sql`select id from peregrine.mobile_devices where token = 'ExpoPushToken[mobile_test_device]'`;
    expect(rows).toHaveLength(0);
    await sql`delete from peregrine.notification_preferences where user_id = ${userId}`;
  });
});
