import type { MetadataRoute } from "next";

/** Lets phones install the site as an app with the bottle icon and no browser chrome. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Nakrahh Scheduler",
    short_name: "Nakrahh",
    description: "The Nakrahh salon's shared appointment schedule",
    start_url: "/",
    display: "standalone",
    background_color: "#faf8f5",
    theme_color: "#faf8f5",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
