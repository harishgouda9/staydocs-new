import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { MonitoringInit } from "@/components/providers/MonitoringInit";
import { ServiceWorkerManager } from "@/components/providers/ServiceWorkerManager";

// Inter only — weights 400 / 500 / 600. Never 700, never italic (04-UIUX-BRIEF §3).
const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "StayDocs",
  description:
    "Every booking — walk-in, call, and online — on one screen. Never give the same room to two guests.",
  applicationName: "StayDocs",
  // PWA install (02-TRD §6 / Phase 11). The manifest + maskable icons + iOS meta
  // make the app installable to the home screen and launchable standalone.
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "StayDocs",
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#FBF9F6",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  // Cover the iOS notch/safe-areas so the standalone PWA fills the screen.
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={inter.variable}>
      <body>
        <ServiceWorkerManager />
        <MonitoringInit />
        {children}
      </body>
    </html>
  );
}
