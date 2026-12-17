import type { Metadata, Viewport } from "next";
import { Fredoka, Nunito } from "next/font/google";
import "./globals.css";
import { UserBar } from "@/components/UserBar";
import { Toaster } from "@/components/ui";

const title = Fredoka({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--font-title" });
const body = Nunito({ subsets: ["latin"], weight: ["400", "600", "800"], variable: "--font-body" });

export const metadata: Metadata = {
  title: "Amigo secreto",
  description: "Organiza tu amigo secreto: invitaciones por enlace, confirmación por correo y sorteo automático.",
  robots: { index: false },
  appleWebApp: { capable: true, title: "Amigo secreto", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover", // la app llega hasta los bordes; los márgenes salen de env(safe-area-inset-*)
  themeColor: "#a00d25",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${title.variable} ${body.variable}`}>
      <body>
        <Toaster>
          <UserBar />
          {children}
        </Toaster>
      </body>
    </html>
  );
}
