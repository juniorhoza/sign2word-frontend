import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import SiteNav from "@/components/SiteNav";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Sign to Speech",
  description: "Sign ASL letters, numbers and words to your webcam and hear them spoken aloud.",
};

export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f5f7" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-canvas font-sans text-ink pb-[calc(4.5rem+env(safe-area-inset-bottom))] sm:pb-0">
        <SiteNav />
        {children}
        <footer className="mx-auto w-full max-w-6xl px-5 pb-10 pt-6">
          <div className="flex flex-col gap-2 border-t border-line pt-6 text-xs text-ink-3 sm:flex-row sm:items-center sm:justify-between">
            <p>Sign to Speech. Recognition runs entirely in your browser.</p>
            <p>Your camera video never leaves your device.</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
