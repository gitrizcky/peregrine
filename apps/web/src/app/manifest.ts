import type { MetadataRoute } from "next";

// Makes KanbanKita installable to the home screen on Android (Chrome, Samsung Internet) and iOS (Safari).
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "KanbanKita",
    short_name: "KanbanKita",
    description: "Project management untuk tim kecil.",
    // /login forwards a signed-in person to the workspace they used last.
    start_url: "/login?source=pwa",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#214c3b",
    theme_color: "#214c3b",
    lang: "id",
    categories: ["productivity", "business"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
