import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Session } from "@/features/account/Session";
import { QuranApp } from "@/components/QuranApp";
import { ServiceWorkerRegister } from "@/components/ServiceWorkerRegister";

export const metadata: Metadata = {
  title: "myMuslim",
  description: "Prayer times, daily ibadah, community and Quran learning.",
  applicationName: "myMuslim",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon.svg", apple: "/icon.svg" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f7f3" },
    { media: "(prefers-color-scheme: dark)", color: "#0b1714" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main-content">
          Skip to main content
        </a>
        <Session>
          <QuranApp>{children}</QuranApp>
        </Session>
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
