import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import SiteNav from "@/components/SiteNav";
import { OG_DEFAULTS, TWITTER_DEFAULTS } from "@/lib/site";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// The site's public address, used to turn relative links (like the share image)
// into full URLs. Set NEXT_PUBLIC_SITE_URL when you build for production, e.g.
// NEXT_PUBLIC_SITE_URL=https://sign-to-speech.example.com npm run build
const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`) ||
  "http://localhost:3000";

const description =
  "Sign ASL letters, numbers and words to your webcam and hear them spoken aloud. Learn ASL with lessons, camera practice and quizzes. Runs entirely in your browser.";
const shareTitle = "Sign to Speech | Turn ASL signs into speech";

export const metadata: Metadata = {
  title: "Sign to Speech",
  description,
  applicationName: "Sign to Speech",
  metadataBase: new URL(siteUrl),
  keywords: [
    "ASL",
    "American Sign Language",
    "sign language",
    "sign language to speech",
    "sign language translator",
    "fingerspelling",
    "learn ASL",
    "ASL alphabet",
    "accessibility",
    "deaf",
    "hand tracking",
    "MediaPipe",
    "TensorFlow.js",
  ],
  authors: [{ name: "Frank Junior Hoza Longfor", url: "https://hlfj.dev" }],
  creator: "Frank Junior Hoza Longfor",
  category: "accessibility",
  // Each page sets its own canonical URL (alternates.canonical) so pages don't all
  // point at the home page.
  openGraph: {
    title: shareTitle,
    description,
    ...OG_DEFAULTS,
    url: "/",
  },
  twitter: {
    ...TWITTER_DEFAULTS,
    title: shareTitle,
    description,
  },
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
