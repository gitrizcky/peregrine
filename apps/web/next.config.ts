import type { NextConfig } from "next";
import path from "node:path";

// A prepared build lives inside .deploy/<target>; do not let Next.js infer
// the original checkout's outer lockfile as its tracing/bundler root.
const workspaceRoot = path.resolve(__dirname, "../..");

const nextConfig: NextConfig = {
  output: "standalone",
  outputFileTracingIncludes: { "/*": ["./content/guides/**/*.md"] },
  outputFileTracingRoot: workspaceRoot,
  turbopack: { root: workspaceRoot },
  // E2E builds use their own directory so they never disturb a running `next dev`.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  transpilePackages: ["@peregrine/database", "@peregrine/types"],
};

export default nextConfig;
