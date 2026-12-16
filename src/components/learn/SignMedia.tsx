/* eslint-disable @next/next/no-img-element -- static export, plain images are right here */
"use client";

import type { LearnData } from "@/lib/learn/data";
import { SIGN_TIPS } from "@/lib/learn/signTips";
import type { SignKind } from "@/lib/learn/themes";

// The reference for one sign: a photo for letters and numbers, a looping clip for
// words. Without media yet it falls back to the handshape description.
export default function SignMedia({
  sign,
  kind,
  data,
  size = "md",
  still = false,
}: {
  sign: string;
  kind: SignKind;
  data: LearnData;
  size?: "sm" | "md" | "lg";
  still?: boolean; // words: show the still instead of the moving clip
}) {
  const box = size === "lg" ? "max-w-sm" : size === "md" ? "max-w-[14rem]" : "max-w-[9rem]";
  const src = kind === "letter" ? data.signMedia[sign] : still ? data.wordMedia[sign]?.still : data.wordMedia[sign]?.clip;
  if (src) {
    return (
      <div className={`w-full ${box} overflow-hidden rounded-2xl bg-black ring-1 ring-line`}>
        <img src={src} alt={`ASL sign for ${sign}`} className={`${kind === "word" ? "aspect-[4/3]" : "aspect-square"} w-full object-contain`} loading="lazy" />
      </div>
    );
  }
  const tip = kind === "letter" ? SIGN_TIPS[sign] : null;
  return (
    <div
      className={`flex aspect-square w-full ${box} flex-col items-center justify-center gap-2 rounded-2xl bg-fill p-3 text-center`}
    >
      <span className={`font-semibold tracking-tight text-ink ${size === "sm" ? "text-3xl" : "text-5xl"}`}>
        {kind === "letter" ? sign : "🎬"}
      </span>
      {size !== "sm" && (
        <span className="text-xs leading-relaxed text-ink-2">{tip ?? "No reference clip yet. Add WLASL clips to see this sign."}</span>
      )}
    </div>
  );
}
