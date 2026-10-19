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
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
