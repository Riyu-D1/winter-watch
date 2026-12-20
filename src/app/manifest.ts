import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Winter Watch — neighbours checking in",
    short_name: "Winter Watch",
    description:
      "Know who is safe, who needs help and who has not checked in during a cold snap, snowstorm or power cut.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#e8edf1",
    theme_color: "#0f2740",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
