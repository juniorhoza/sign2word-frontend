"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import LessonView from "@/components/learn/LessonView";
import Page from "@/components/ui/Page";

// One page for every lesson (/learn/lesson/?t=numbers), so word lessons can be
// built in the browser from whatever words the installed model knows.
function Lesson() {
  const params = useSearchParams();
  const id = params.get("t") ?? "";
  // ?s= comes from Learn search: highlight that sign in the lesson.
  return <LessonView key={id} themeId={id} focus={params.get("s") ?? undefined} />;
}

export default function LessonPage() {
  return (
    <Page>
      <Suspense fallback={null}>
        <Lesson />
      </Suspense>
    </Page>
  );
}
