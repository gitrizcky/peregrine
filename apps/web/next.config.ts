import type { NextConfig } from "next";
import path from "node:path";
import { config as loadEnv } from "dotenv";

// A prepared build lives inside .deploy/<target>; do not let Next.js infer
// the original checkout's outer lockfile as its tracing/bundler root.
const workspaceRoot = path.resolve(__dirname, "../..");
// Local secrets (DATABASE_URL, MIDTRANS_*) live in the repo-root .env.local; Next.js only reads apps/web by default.
// dotenv never overrides variables already set, so platform-set values (Render) always win.
loadEnv({ path: path.join(workspaceRoot, ".env.local"), quiet: true });

const nextConfig: NextConfig = {
  output: "standalone",
  outputFileTracingIncludes: { "/*": ["./content/guides/**/*.md"] },
  outputFileTracingRoot: workspaceRoot,
  turbopack: { root: workspaceRoot },
  // E2E builds use their own directory so they never disturb a running `next dev`.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // AVIF first (smaller screenshots); browsers without support get WebP. The default quality of 75 smears the small
  // text in screenshots; as the only allowed value, 90 applies to every image.
  images: { formats: ["image/avif", "image/webp"], qualities: [90] },
  transpilePackages: ["@peregrine/scheduling", "@peregrine/database", "@peregrine/types"],
  // The app has three root layouts, so a single app/not-found.tsx cannot cover unmatched URLs.
  experimental: {
    globalNotFound: true,
    agentUpgrade: "security",
    // Trello imports upload a board export of up to 2 MB as multipart form data. The limit covers the raw
    // request body, so it leaves room for multipart overhead. ClickUp keeps its own 500 KB check.
    serverActions: { bodySizeLimit: "4mb" },
  },
  // The service worker must never be served stale, or installed apps keep running an old copy.
  headers() {
    return Promise.resolve([
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        ],
      },
    ]);
  },
  redirects() {
    return [
      // PMFlow became Moovit (October 2026), and Moovit became KanbanKita (November 2026, to leave the
      // public-transit app's name). Keep every old host attached in Render so each indexed URL,
      // bookmark, and invitation link moves to the same path on the current domain in ONE hop; never
      // point an old host at another old host.
      ...["pmflow.rizcky.com", "moovit.work", "www.moovit.work", "www.kanbankita.my.id"].map((host) => ({
        source: "/:path*",
        has: [{ type: "host" as const, value: host }],
        destination: "https://kanbankita.my.id/:path*",
        permanent: true,
      })),
      { source: "/pricing", destination: "/harga", permanent: true },
      // Guides renamed when the site moved from "tim software" to "tim kecil" (October 2026).
      ...[
        ["memulai-tim-software", "memulai-project-management-tim-kecil"],
        ["kanban-tim-software", "kanban-board-tim-kecil"],
        ["menulis-tugas-yang-jelas", "menulis-task-yang-jelas"],
        ["template-backlog-produk", "template-product-backlog"],
      ].map(([from, to]) => ({ source: `/panduan/${from}`, destination: `/panduan/${to}`, permanent: true })),
    ];
  },
};

export default nextConfig;
