import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // E2E builds use their own directory so they never disturb a running `next dev`.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  transpilePackages: ["@peregrine/database", "@peregrine/types"],
};

export default nextConfig;
