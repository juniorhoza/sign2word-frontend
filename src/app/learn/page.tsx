import type { Metadata } from "next";
import LearnHub from "@/components/learn/LearnHub";
import Page, { PageHeader } from "@/components/ui/Page";

export const metadata: Metadata = {
  title: "Learn · Sign to Speech",
  description: "Learn ASL letters, numbers and words with camera practice and quizzes.",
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
