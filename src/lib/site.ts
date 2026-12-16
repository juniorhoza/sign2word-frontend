import type { Metadata } from "next";

// Shared share-card fields (Open Graph and X/Twitter). A page that sets its own
// `openGraph` or `twitter` replaces the layout's one entirely, so pages spread
// these back in.
const OG_IMAGE = {
  url: "/og.png", // 1200 x 630, in public/
  width: 1200,
  height: 630,
  alt: "Sign to Speech: turn ASL signs into speech, right in your browser",
};

type OpenGraph = NonNullable<Metadata["openGraph"]>;
type Twitter = NonNullable<Metadata["twitter"]>;

export const OG_DEFAULTS = {
  type: "website" as const,
  siteName: "Sign to Speech",
  locale: "en_US",
  images: [OG_IMAGE],
} satisfies OpenGraph;

export const TWITTER_DEFAULTS = {
  card: "summary_large_image" as const,
  images: [OG_IMAGE.url],
} satisfies Twitter;
