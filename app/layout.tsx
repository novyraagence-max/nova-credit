import type { Metadata, Viewport } from "next";
import { Inter, Outfit } from "next/font/google";
import "./globals.css";
import { Coquille } from "@/components/Coquille";
import { SCRIPT_THEME } from "@/lib/theme";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", weight: ["400", "500"] });
const outfit = Outfit({ subsets: ["latin"], variable: "--font-outfit", weight: ["300", "400", "600"] });

export const metadata: Metadata = {
  title: "Nova Crédit",
  description: "Suivi des prêts, versements et cautions",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Nova Crédit", statusBarStyle: "default" },
  icons: { apple: "/icone-180.png" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#0B3D2E",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={`${inter.variable} ${outfit.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_THEME }} />
      </head>
      <body>
        <Coquille>{children}</Coquille>
      </body>
    </html>
  );
}
