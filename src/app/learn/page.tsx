import type { Metadata } from "next";
import { OG_DEFAULTS, TWITTER_DEFAULTS } from "@/lib/site";
import LearnHub from "@/components/learn/LearnHub";
import Page, { PageHeader } from "@/components/ui/Page";

const title = "Learn · Sign to Speech";
const description = "Learn ASL letters, numbers and words with camera practice and quizzes.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/learn/" },
  openGraph: { ...OG_DEFAULTS, title, description, url: "/learn/" },
  twitter: { ...TWITTER_DEFAULTS, title, description },
};

export default function LearnPage() {
  return (
    <Page>
      <PageHeader eyebrow="Learn ASL" title="Practice, with feedback.">
        Pick a lesson, study the signs, then copy them on camera. The same models that power the site tell you how close you are.
      </PageHeader>
      <LearnHub />
    </Page>
  );
}
