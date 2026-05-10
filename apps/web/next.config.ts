import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@peregrine/database", "@peregrine/types"],
};

export default nextConfig;
