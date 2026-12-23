import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "My Commuter Train",
    short_name: "My Train",
    description: "Live times, platforms and delays for your train.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffd21f",
    theme_color: "#ffd21f",
    icons: [
      { src: "/icon-192-v2.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512-v2.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512-v2.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
