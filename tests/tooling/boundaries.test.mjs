import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const repository = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
function check(t, files) {
  const fixture = mkdtempSync(join(tmpdir(), "peregrine-boundaries-"));
  t.after(() => rmSync(fixture, { recursive: true, force: true }));
  const manifests = {
    "package.json": { private: true },
    "apps/web/package.json": { name: "@peregrine/web", dependencies: { "@peregrine/types": "0.1.0", "@peregrine/database": "0.1.0" } },
    "packages/types/package.json": { name: "@peregrine/types", exports: "./src/index.ts" },
    "packages/database/package.json": { name: "@peregrine/database", exports: "./src/index.ts" },
  };
  for (const [path, contents] of Object.entries({ ...manifests, ...files })) {
    const dest = join(fixture, path);
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, typeof contents === "string" ? contents : JSON.stringify(contents));
  }
  return spawnSync(process.execPath, [join(repository, "scripts/check-boundaries.mjs"), "--root", fixture, "--tools", process.env.BOUNDARY_TOOLS || repository], { encoding: "utf8" });
}

test("allows shared types and Server Actions from a web client", t => {
  const result = check(t, {
    "packages/types/src/index.ts": "export type Task = { id: string };",
    "packages/database/src/index.ts": "export const db = {};",
    "apps/web/src/actions/save.ts": '"use server"; import { db } from "@peregrine/database"; export async function save() { return !!db; }',
    "apps/web/src/components/form.tsx": '"use client"; import type { Task } from "@peregrine/types"; import { save } from "../actions/save";',
  });
  assert.equal(result.status, 0, result.stderr);
});

test("rejects a database dependency in shared types, even if declared", t => {
  const result = check(t, {
    "packages/types/package.json": { name: "@peregrine/types", exports: "./src/index.ts", dependencies: { "@peregrine/database": "0.1.0" } },
    "packages/types/src/index.ts": 'import { db } from "@peregrine/database";',
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Forbidden workspace dependency/);
});

test("rejects relative imports across workspaces", t => {
  const result = check(t, {
    "apps/web/src/task.ts": 'import "../../../packages/database/src/private";',
    "packages/database/src/private.ts": "export {};",
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /leaves its workspace/);
});

test("rejects Next.js in the database package even when added to its manifest", t => {
  const result = check(t, {
    "packages/database/package.json": { name: "@peregrine/database", exports: "./src/index.ts", dependencies: { next: "16.4.2" } },
    "packages/database/src/index.ts": 'import "next/headers";',
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Platform dependency next does not belong/);
});

test("rejects Node and platform imports in shared client packages", t => {
  const result = check(t, { "packages/types/src/index.ts": 'export { readFileSync } from "node:fs";' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Shared client code cannot import platform module/);
});

test("rejects a database import reached through a client helper", t => {
  const result = check(t, {
    "packages/database/src/index.ts": "export const db = {};",
    "apps/web/src/lib/helper.ts": 'export { db } from "@peregrine/database";',
    "apps/web/src/components/card.tsx": '"use client"; import { db } from "../lib/helper";',
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Client import reaches server code/);
});

test("rejects literal dynamic imports of server code from clients", t => {
  const result = check(t, {
    "apps/web/src/components/card.tsx": '"use client"; const load = () => import("@peregrine/database");',
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Client import reaches server code/);
});

test("keeps the scheduling engine platform independent", t => {
  const result = check(t, {
    "packages/scheduling/package.json": { name: "@peregrine/scheduling", dependencies: { "@peregrine/types": "0.1.0" }, exports: "./src/index.ts" },
    "packages/scheduling/src/index.ts": 'import { readFileSync } from "node:fs";',
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Shared client code cannot import platform module/);
});
