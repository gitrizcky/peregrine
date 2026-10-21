// Builds the app once into its own directory, then serves it twice:
//   E2E_PORT      -> the dedicated E2E database
//   E2E_PORT + 1  -> an unreachable database, for the workspace error state
import { execSync, spawn } from "node:child_process";

const port = Number(process.env.E2E_PORT ?? 3200);
const env = {
  ...process.env,
  NEXT_DIST_DIR: ".next-e2e",
  NEXT_TELEMETRY_DISABLED: "1",
};

execSync(
  `npm run build -w @peregrine/web${process.env.E2E_WEBPACK === "1" ? " -- --webpack" : ""}`,
  { env, stdio: "inherit" },
);

const servers = [
  { port, databaseUrl: env.DATABASE_URL },
  {
    port: port + 1,
    databaseUrl: "postgres://unreachable:unreachable@127.0.0.1:1/unreachable",
  },
].map(({ port: serverPort, databaseUrl }) =>
  spawn("npx", ["next", "start", "-p", String(serverPort)], {
    cwd: "apps/web",
    env: { ...env, DATABASE_URL: databaseUrl },
    stdio: "inherit",
  }),
);

function stop() {
  for (const server of servers) server.kill("SIGTERM");
  process.exit(0);
}

process.on("SIGTERM", stop);
process.on("SIGINT", stop);
for (const server of servers) server.on("exit", (code) => code && stop());
