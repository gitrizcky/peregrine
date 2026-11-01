import { readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { isWorkspacePath, nonWorkspaceSegments } from "./route-access";

const appDir = path.join(__dirname, "../app");
const routeDirs = (dir: string) =>
  readdirSync(path.join(appDir, dir), { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith("(") && !entry.name.startsWith("["))
    .map((entry) => entry.name);

describe("route access", () => {
  it("lists every top-level route that is not a workspace", () => {
    const routes = [...routeDirs("."), ...routeDirs("(marketing)"), ...routeDirs("(auth)")];
    expect(routes.filter((route) => !nonWorkspaceSegments.has(route))).toEqual([]);
  });

  it("treats only unknown first segments as workspace paths", () => {
    expect(isWorkspacePath("/")).toBe(false);
    expect(isWorkspacePath("/panduan/apa-itu-scrum")).toBe(false);
    expect(isWorkspacePath("/login")).toBe(false);
    expect(isWorkspacePath("/acme")).toBe(true);
    expect(isWorkspacePath("/acme/team/abc/board")).toBe(true);
  });
});
