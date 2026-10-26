import { existsSync, readFileSync, readdirSync } from "node:fs";
import { builtinModules, createRequire } from "node:module";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const option = name => {
  const index = process.argv.indexOf(name);
  return index < 0 ? undefined : process.argv[index + 1];
};
const root = resolve(option("--root") || join(dirname(fileURLToPath(import.meta.url)), ".."));
const require = createRequire(join(resolve(option("--tools") || root), "package.json"));
const ts = require("typescript");
const portable = new Set(["@peregrine/types", "@peregrine/api-client", "@peregrine/scheduling"]);
const allowed = {
  "@peregrine/web": ["@peregrine/scheduling", "@peregrine/types", "@peregrine/api-client", "@peregrine/database"],
  "@peregrine/mobile": ["@peregrine/types", "@peregrine/api-client"],
  "@peregrine/notification-worker": ["@peregrine/types", "@peregrine/database"],
  "@peregrine/scheduling": ["@peregrine/types"],
  "@peregrine/types": [],
  "@peregrine/api-client": ["@peregrine/types"],
  "@peregrine/database": ["@peregrine/types"],
};
const readJson = file => JSON.parse(readFileSync(file, "utf8"));
const rootManifest = readJson(join(root, "package.json"));
const workspaces = [];
for (const parent of ["apps", "packages"]) {
  if (!existsSync(join(root, parent))) continue;
  for (const entry of readdirSync(join(root, parent), { withFileTypes: true })) {
    const directory = join(root, parent, entry.name);
    if (entry.isDirectory() && existsSync(join(directory, "package.json"))) {
      workspaces.push({ directory, manifest: readJson(join(directory, "package.json")) });
    }
  }
}
const byName = new Map(workspaces.map(w => [w.manifest.name, w]));
const files = new Map();
const errors = [];
const own = file => workspaces.find(w => file.startsWith(w.directory + sep));
const report = (file, message) => errors.push(`${relative(root, file)}: ${message}`);
const packageName = spec => spec.startsWith("@") ? spec.split("/").slice(0, 2).join("/") : spec.split("/")[0];
const isBuiltin = spec => spec.startsWith("node:") || builtinModules.includes(spec);
const isPlatform = spec => isBuiltin(spec) || /^(next|react|react-dom|react-native|expo)(\/|$|-)/.test(spec) || spec === "server-only";
const nativeModule = spec => /^(expo|react-native)(\/|$|-)/.test(spec) || /^@(expo|react-native|react-native-community)\//.test(spec);
const forbiddenPlatform = (name, spec) => {
  if (name === "@peregrine/web") return nativeModule(spec);
  if (name === "@peregrine/mobile") return /^(next|react-dom|postgres|drizzle-orm)(\/|$)/.test(spec) || spec === "server-only";
  if (name === "@peregrine/database" || name === "@peregrine/notification-worker") return nativeModule(spec) || /^(next|react|react-dom)(\/|$)/.test(spec);
  return false;
};

function scan(directory, workspace) {
  if (!existsSync(directory)) return;
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const file = join(directory, entry.name);
    if (entry.isDirectory()) scan(file, workspace);
    else if (/\.[cm]?[jt]sx?$/.test(file) && !file.endsWith(".d.ts")) {
      const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
      const imports = [];
      const directives = source.statements.filter(ts.isExpressionStatement)
        .filter(s => ts.isStringLiteral(s.expression)).map(s => s.expression.text);
      function visit(node) {
        if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
          const bindings = node.importClause?.namedBindings;
          const exports = node.exportClause;
          const onlyTypes = node.isTypeOnly || node.importClause?.isTypeOnly ||
            (!node.importClause?.name && bindings && ts.isNamedImports(bindings) && bindings.elements.length > 0 && bindings.elements.every(e => e.isTypeOnly)) ||
            (exports && ts.isNamedExports(exports) && exports.elements.length > 0 && exports.elements.every(e => e.isTypeOnly));
          imports.push({ spec: node.moduleSpecifier.text, typeOnly: !!onlyTypes });
        } else if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(node.expression) && node.expression.text === "require"))) {
          const arg = node.arguments[0];
          if (arg && ts.isStringLiteralLike(arg)) imports.push({ spec: arg.text, typeOnly: false });
        } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument) && ts.isStringLiteral(node.argument.literal)) {
          imports.push({ spec: node.argument.literal.text, typeOnly: true });
        }
        if (portable.has(workspace.manifest.name) && ts.isPropertyAccessExpression(node) && node.getText(source) === "process.env") {
          report(file, "Shared client packages must receive configuration as arguments, not read process.env.");
        }
        ts.forEachChild(node, visit);
      }
      visit(source);
      files.set(file, { workspace, imports, directives });
    }
  }
}

for (const workspace of workspaces) {
  const name = workspace.manifest.name;
  const deps = { ...workspace.manifest.dependencies, ...workspace.manifest.devDependencies, ...workspace.manifest.peerDependencies, ...workspace.manifest.optionalDependencies };
  for (const dep of Object.keys(deps)) {
    if (dep.startsWith("@peregrine/") && !allowed[name]?.includes(dep)) report(join(workspace.directory, "package.json"), `Forbidden workspace dependency ${dep}.`);
    if (portable.has(name) && isPlatform(dep)) report(join(workspace.directory, "package.json"), `Shared client package cannot depend on ${dep}.`);
    if (forbiddenPlatform(name, dep)) report(join(workspace.directory, "package.json"), `Platform dependency ${dep} does not belong in ${name}.`);
  }
  for (const folder of ["src", "app", "__tests__", "scripts"]) scan(join(workspace.directory, folder), workspace);
}

function resolveImport(file, spec) {
  let target;
  const workspace = own(file);
  if (spec.startsWith(".")) target = resolve(dirname(file), spec);
  else if (spec.startsWith("@/") && workspace?.manifest.name === "@peregrine/web") target = join(workspace.directory, "src", spec.slice(2));
  else {
    const dependency = byName.get(packageName(spec));
    if (dependency) {
      const key = spec === dependency.manifest.name ? "." : "." + spec.slice(dependency.manifest.name.length);
      const exports = dependency.manifest.exports;
      const entry = typeof exports === "string" ? (key === "." ? exports : undefined) : exports?.[key];
      if (typeof entry === "string") target = join(dependency.directory, entry);
    }
  }
  if (!target) return;
  return [target, ...[".ts", ".tsx", ".js", ".jsx", "/index.ts", "/index.tsx"].map(ext => target.replace(/\.js$/, "") + ext)].find(path => files.has(path));
}

for (const [file, data] of files) {
  const name = data.workspace.manifest.name;
  const deps = { ...rootManifest.devDependencies, ...data.workspace.manifest.dependencies, ...data.workspace.manifest.devDependencies, ...data.workspace.manifest.peerDependencies, ...data.workspace.manifest.optionalDependencies };
  for (const { spec } of data.imports) {
    const target = resolveImport(file, spec);
    const dependency = target && own(target);
    if (spec.startsWith(".") && !resolve(dirname(file), spec).startsWith(data.workspace.directory + sep)) {
      report(file, `Import ${spec} leaves its workspace; use a declared package export.`);
    }
    if (spec.startsWith("@peregrine/")) {
      const pkg = packageName(spec);
      if (!allowed[name]?.includes(pkg) || !data.workspace.manifest.dependencies?.[pkg]) report(file, `Import ${spec} is not an allowed, declared workspace dependency.`);
    }
    if (dependency && dependency !== data.workspace && !spec.startsWith("@peregrine/")) report(file, `Cross-workspace import ${spec} must use a package export.`);
    if (portable.has(name) && isPlatform(spec)) report(file, `Shared client code cannot import platform module ${spec}.`);
    if (name === "@peregrine/mobile" && isBuiltin(spec)) report(file, `Mobile application code cannot import Node module ${spec}.`);
    if (forbiddenPlatform(name, spec)) report(file, `Platform import ${spec} does not belong in ${name}.`);
    if (!spec.startsWith(".") && !spec.startsWith("@/") && !isBuiltin(spec) && spec !== "server-only" && !deps[packageName(spec)]) report(file, `Undeclared dependency ${packageName(spec)}.`);
  }
}

// Follow runtime imports from client components, including shared packages.
// A module-level "use server" is a supported Next.js Server Action boundary.
for (const [entry, data] of files) {
  if (!data.directives.includes("use client")) continue;
  const visited = new Set();
  function visit(file) {
    if (visited.has(file)) return;
    visited.add(file);
    const current = files.get(file);
    if (!current || current.directives.includes("use server")) return;
    for (const { spec, typeOnly } of current.imports) {
      if (typeOnly) continue;
      const target = resolveImport(file, spec);
      if (spec === "server-only" || isBuiltin(spec) || spec.startsWith("@peregrine/database") || (target && relative(root, target).replaceAll(sep, "/").startsWith("apps/web/src/lib/server/"))) {
        report(entry, `Client import reaches server code: ${relative(root, file)} -> ${spec}.`);
      } else if (target) visit(target);
    }
  }
  visit(entry);
}

if (errors.length) {
  console.error([...new Set(errors)].join("\n"));
  process.exitCode = 1;
} else console.log(`Import boundaries passed (${workspaces.length} workspaces, ${files.size} source files).`);
