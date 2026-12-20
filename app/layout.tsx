import type { Metadata } from "next";
import "./globals.css";
import { AuthHashErrors } from "@/components/layout/AuthHashErrors";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { VibeController } from "@/components/layout/VibeController";
import { buildThemeCss, PREPAINT_SCRIPT } from "@/lib/themeCss";

export const metadata: Metadata = {
  title: "Steady — Readiness & Recovery",
  description: "Training-load awareness for athletes and creators: readiness, ACWR and early-warning flags.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon.svg", apple: "/icon.svg" },
  appleWebApp: { capable: true, title: "Steady", statusBarStyle: "black-translucent" },
};

const THEME_CSS = buildThemeCss();

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // data-vibe / data-soft are set on <html> by the pre-paint script and VibeController, never by React.
    <html lang="en" suppressHydrationWarning>
      <head>
        <style dangerouslySetInnerHTML={{ __html: THEME_CSS }} />
        <script dangerouslySetInnerHTML={{ __html: PREPAINT_SCRIPT }} />
      </head>
      <body className="min-h-screen font-sans antialiased">
        <VibeController />
        <AuthHashErrors />
        <Header />
        <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
