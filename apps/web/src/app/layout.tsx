import { color } from "@repo/ui/tokens";
import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import "@repo/ui/styles/globals.css";
import { Providers } from "./providers";

const sans = Geist({ subsets: ["latin"], variable: "--font-sans-next", display: "swap" });

export const metadata: Metadata = {
  title: "PlantSense",
  description: "Identify your plant, check its health and learn how to care for it",
  appleWebApp: { capable: true, title: "PlantSense" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: color.light.page },
    { media: "(prefers-color-scheme: dark)", color: color.dark.page },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={sans.variable}>
      <body className="flex min-h-dvh flex-col font-sans">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
