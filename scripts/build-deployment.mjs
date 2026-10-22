import { cpSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { prepare, root, run, targetDirectory, targets } from "./prepare-build.mjs";

const target = process.argv[2];
const prepared = process.argv.includes("--prepared");
const out = prepared ? targetDirectory(target) : prepare(target);
if (!prepared) run("npm", ["ci", "--include=dev"], out);
run(process.execPath, [join(root, "scripts/check-boundaries.mjs"), "--tools", out]);
run("npm", ["run", "build", "--workspace", targets[target]], out);

if (target === "web") {
  const app = join(out, "apps/web");
  const dist = process.env.NEXT_DIST_DIR || ".next";
  const standalone = join(app, dist, "standalone/apps/web");
  if (!existsSync(join(standalone, "server.js"))) throw new Error("Missing standalone web server.");
  mkdirSync(join(standalone, dist), { recursive: true });
  cpSync(join(app, dist, "static"), join(standalone, dist, "static"), { recursive: true });
  cpSync(join(app, "public"), join(standalone, "public"), { recursive: true });
  console.log("Standalone server includes CSS, JavaScript, fonts, and public assets.");
}
