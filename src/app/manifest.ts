import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "R1 Car Wash",
    short_name: "R1 Car Wash",
    description: "R1 Car Wash billing and loyalty",
    start_url: "/login",
    scope: "/",
    display: "standalone",
    display_override: ["standalone"],
    prefer_related_applications: false,
    background_color: "#ffffff",
    theme_color: "#0b0b0d",
    icons: [
      {
        src: "/r1-carwash-icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/r1-carwash-icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
    ],
  };
}
