import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Amigo secreto",
    short_name: "Amigo secreto",
    description: "Organiza tu amigo secreto: invitaciones por enlace, confirmación por correo y sorteo privado.",
    start_url: "/",
    display: "standalone",
    background_color: "#fff8f0",
    theme_color: "#a00d25",
    lang: "es",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
