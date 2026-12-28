import { readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { isUnknownRootFile, isWorkspacePath, nonWorkspaceSegments, rootFiles } from "./route-access";

const appDir = path.join(__dirname, "../app");
const routeDirs = (dir: string) =>
  readdirSync(path.join(appDir, dir), { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith("(") && !entry.name.startsWith("["))
    .map((entry) => entry.name);

describe("route access", () => {
  it("lists every top-level route that is not a workspace", () => {
    const routes = [...routeDirs("."), ...routeDirs("(marketing)"), ...routeDirs("(auth)"), ...routeDirs("(founder)")];
    expect(routes.filter((route) => !nonWorkspaceSegments.has(route))).toEqual([]);
  });

  it("treats only unknown first segments as workspace paths", () => {
    expect(isWorkspacePath("/")).toBe(false);
    expect(isWorkspacePath("/panduan/apa-itu-scrum")).toBe(false);
    expect(isWorkspacePath("/login")).toBe(false);
    expect(isWorkspacePath("/acme")).toBe(true);
    expect(isWorkspacePath("/acme/team/abc/board")).toBe(true);
    expect(isWorkspacePath("/robots.txt")).toBe(false);
    expect(isWorkspacePath("/favicon.ico")).toBe(false);
  });

  it("lists every root file served from public/ or an app metadata route", () => {
    const publicFiles = readdirSync(path.join(__dirname, "../../public"), { withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => `/${entry.name}`);
    // app/robots.ts, app/sitemap.ts, app/manifest.ts, app/icon.svg and app/llms.txt/route.ts are served at the root.
    expect([...rootFiles].sort()).toEqual([...publicFiles, "/robots.txt", "/sitemap.xml", "/manifest.webmanifest", "/icon.svg", "/llms.txt"].sort());
  });

  it("answers unknown root-level files with a 404 instead of the workspace route", () => {
    expect(isUnknownRootFile("/random.php")).toBe(true);
    expect(isUnknownRootFile("/wp-login.php")).toBe(true);
    expect(isUnknownRootFile("/xmlrpc.php")).toBe(true);
    expect(isUnknownRootFile("/manifest.webmanifest")).toBe(false);
    expect(isUnknownRootFile("/sw.js")).toBe(false);
    expect(isUnknownRootFile("/favicon.ico")).toBe(false);
    expect(isUnknownRootFile("/robots.txt")).toBe(false);
    expect(isUnknownRootFile("/llms.txt")).toBe(false);
    // Nested paths, workspaces, and ordinary pages are not root files.
    expect(isUnknownRootFile("/screenshots/board.png")).toBe(false);
    expect(isUnknownRootFile("/acme")).toBe(false);
    expect(isUnknownRootFile("/")).toBe(false);
  });
});
