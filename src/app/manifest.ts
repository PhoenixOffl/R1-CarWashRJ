import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "R1 Car Wash",
    short_name: "R1 Car Wash",
    description: "R1 Car Wash billing and loyalty",
    start_url: "/",
    scope: "/",
    display: "standalone",
    display_override: ["standalone"],
    background_color: "#ffffff",
    theme_color: "#0b0b0d",
    icons: [
      {
        src: "/r1-original-og-logo.png",
        sizes: "1024x1024",
        type: "image/png",
        purpose: "any maskable",
      },
    ],
  };
}
