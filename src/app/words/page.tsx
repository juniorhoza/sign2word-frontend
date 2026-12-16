import type { Metadata } from "next";
import { OG_DEFAULTS, TWITTER_DEFAULTS } from "@/lib/site";
import SignToSpeech from "@/components/SignToSpeech";
import Page, { PageHeader } from "@/components/ui/Page";
import Tips from "@/components/ui/Tips";
import { Lock, Pause, Person } from "@/components/ui/icons";

const title = "Words · Sign to Speech";
const description = "Sign whole ASL words, with one or both hands, and hear them spoken aloud.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/words/" },
  openGraph: { ...OG_DEFAULTS, title, description, url: "/words/" },
  twitter: { ...TWITTER_DEFAULTS, title, description },
};

export default function WordsPage() {
  return (
    <Page>
      <PageHeader eyebrow="ASL words" title="Sign whole words.">
        Sign a word with one or both hands, then pause or lower your hands. It watches both hands and your upper body, names the
        word and reads it aloud.
      </PageHeader>

      <section className="animate-fade-up" style={{ animationDelay: "300ms" }}>
        <SignToSpeech mode="words" />
      </section>

      <Tips
        items={[
          {
            icon: <Person className="size-5.5" />,
            title: "Both hands, upper body",
            body: "Most words use two hands, and where they are on your body matters. Sit back so your head, shoulders and both hands fit in the picture.",
          },
          {
            icon: <Pause className="size-5.5" />,
            title: "One word at a time",
            body: "Start with your hands still, sign the word, then pause or drop your hands. The red badge shows when a sign is being recorded.",
          },
          {
            icon: <Lock className="size-5.5" />,
            title: "Private by design",
            body: "Tracking and recognition run in your browser. Video is never uploaded.",
          },
        ]}
      />
    </Page>
  );
}
