import { color } from "@repo/ui/tokens";
import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "PlantSense",
    short_name: "PlantSense",
    description: "Identify your plant, check its health and learn how to care for it",
    start_url: "/",
    display: "standalone",
    background_color: color.light.page,
    theme_color: color.light.primary,
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
