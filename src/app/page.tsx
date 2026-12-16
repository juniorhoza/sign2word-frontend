import type { Metadata } from "next";
import Link from "next/link";
import SignToSpeech from "@/components/SignToSpeech";
import Page, { PageHeader } from "@/components/ui/Page";
import Tips from "@/components/ui/Tips";
import { ChevronRight, Lock, Repeat, Sun } from "@/components/ui/icons";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

export default function Home() {
  return (
    <Page>
      <PageHeader
        size="lg"
        eyebrow="ASL fingerspelling"
        title={
          <>
            Your hands,
            <br />
            <span className="text-gradient">heard.</span>
          </>
        }
        actions={
          <>
            <a href="#studio" className="btn btn-primary btn-lg">
              Start signing
            </a>
            <Link href="/learn" className="link inline-flex items-center gap-1 text-[17px]">
              Learn ASL <ChevronRight className="size-4" />
            </Link>
          </>
        }
      >
        Sign letters and numbers to your camera. Hold each sign until the ring fills, lower your hand to end a word, and it&apos;s
        read aloud.
      </PageHeader>

      <section id="studio" className="animate-fade-up" style={{ animationDelay: "350ms" }}>
        <SignToSpeech />
      </section>

      <Tips
        items={[
          {
            icon: <Sun className="size-5.5" />,
            title: "Good light, plain background",
            body: "Keep your whole hand in view, about an arm's length from the camera.",
          },
          {
            icon: <Repeat className="size-5.5" />,
            title: "Double letters",
            body: "Drop your hand out of view for a moment, then sign the letter again.",
          },
          {
            icon: <Lock className="size-5.5" />,
            title: "Private by design",
            body: "Hand tracking and recognition run in your browser. Video is never uploaded.",
          },
        ]}
      />
    </Page>
  );
}
