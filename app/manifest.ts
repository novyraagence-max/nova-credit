import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Nova Crédit",
    short_name: "Nova Crédit",
    description: "Suivi des prêts, versements et cautions",
    start_url: "/",
    display: "standalone",
    background_color: "#F7FAF8",
    theme_color: "#0B3D2E",
    lang: "fr",
    icons: [
      { src: "/icone-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icone-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
  };
}
