import type { Metadata, Viewport } from "next";
import { Fredoka, Nunito } from "next/font/google";
import "./globals.css";
import { UserBar } from "@/components/UserBar";

const title = Fredoka({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--font-title" });
const body = Nunito({ subsets: ["latin"], weight: ["400", "600", "800"], variable: "--font-body" });

export const metadata: Metadata = {
  title: "Amigo secreto",
  description: "Organiza tu amigo secreto: invitaciones por enlace, confirmación por correo y sorteo automático.",
  robots: { index: false },
};

export const viewport: Viewport = { themeColor: "#c8102e" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${title.variable} ${body.variable}`}>
      <body>
        <UserBar />
        {children}
      </body>
    </html>
  );
}
