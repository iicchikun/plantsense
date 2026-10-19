import { color } from "@repo/ui/tokens";
import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "PlantSense",
    short_name: "PlantSense",
    description: "Check whether your plant is healthy from a photo",
    start_url: "/",
    display: "standalone",
    background_color: color.light.page,
    theme_color: color.light.primary,
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
