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
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
    ],
  };
}
