import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  transpilePackages: ["@peregrine/database", "@peregrine/types"],
};

export default nextConfig;
