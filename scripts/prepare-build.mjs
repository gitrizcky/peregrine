import { cpSync, existsSync, readFileSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const targets = {
  web: "@peregrine/web",
  mobile: "@peregrine/mobile",
  worker: "@peregrine/notification-worker",
};

export function run(command, args, cwd = root) {
  const result = spawnSync(command, args, { cwd, stdio: "inherit", env: process.env });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} failed (${result.status ?? result.signal})`);
}

export function targetDirectory(target) {
  if (!Object.hasOwn(targets, target)) throw new Error("Choose web, mobile, or worker.");
  return join(root, ".deploy", target);
}

export function prepare(target) {
  const out = targetDirectory(target);
  // Only remove our generated directory; never alter an application's source.
  rmSync(out, { recursive: true, force: true });
  const lock = JSON.parse(readFileSync(join(root, "package-lock.json"), "utf8"));
  const version = lock.packages["node_modules/turbo"].version;
  const localTurbo = join(root, "node_modules/turbo/bin/turbo");
  const args = ["prune", targets[target], "--out-dir", out];
  if (existsSync(localTurbo)) run(process.execPath, [localTurbo, ...args]);
  else run("npm", ["exec", "--yes", `--package=turbo@${version}`, "--", "turbo", ...args]);

  // Turbo copies workspace sources, not these root-level build/migration tools.
  cpSync(join(root, "scripts"), join(out, "scripts"), { recursive: true });
  if (target === "web") cpSync(join(root, "drizzle.config.ts"), join(out, "drizzle.config.ts"));

  const pruned = JSON.parse(readFileSync(join(out, "package-lock.json"), "utf8"));
  for (const [key, name] of Object.entries(targets)) {
    if (key === target) continue;
    if (Object.values(pruned.packages).some(pkg => pkg.name === name)) {
      throw new Error(`Isolation failed: ${name} is included in ${target}.`);
    }
  }
  console.log(`Prepared ${target} and its shared dependencies in .deploy/${target}`);
  return out;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  prepare(process.argv[2]);
}
