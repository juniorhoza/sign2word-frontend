"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Book, Hand, Hands } from "@/components/ui/icons";

// Sections of the site.
const SECTIONS = [
  { href: "/", label: "Fingerspell", Icon: Hand },
  { href: "/words", label: "Words", Icon: Hands },
  { href: "/learn", label: "Learn", Icon: Book },
] as const;

export default function SiteNav() {
  const pathname = usePathname();
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  const activeIndex = SECTIONS.findIndex((s) => isActive(s.href));

  return (
    <>
      {/* Top bar: frosted glass, always on top. */}
      <nav className="sticky top-0 z-50 border-b border-line bg-canvas/75 backdrop-blur-xl backdrop-saturate-[1.8]">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-4 px-5">
          <Link href="/" className="group flex items-center gap-2.5 text-[15px] font-semibold tracking-tight text-ink">
           
            Sign to Speech
          </Link>

          {/* Desktop: segmented links with a sliding thumb. */}
          <div className="relative hidden grid-cols-3 rounded-full bg-fill p-1 sm:grid">
            {activeIndex >= 0 && (
              <span
                aria-hidden
                className="absolute bottom-1 left-1 top-1 w-[calc((100%-0.5rem)/3)] rounded-full bg-thumb shadow-[0_3px_8px_rgb(0_0_0/0.12),0_3px_1px_rgb(0_0_0/0.04)] transition-transform duration-500 ease-ios"
                style={{ transform: `translateX(${activeIndex * 100}%)` }}
              />
            )}
            {SECTIONS.map((s, i) => (
              <Link
                key={s.href}
                href={s.href}
                aria-current={i === activeIndex ? "page" : undefined}
                className={`relative z-10 rounded-full px-5 py-1.5 text-center text-sm font-medium transition-colors duration-300 ${
                  i === activeIndex ? "text-ink" : "text-ink-2 hover:text-ink"
                }`}
              >
                {s.label}
              </Link>
            ))}
          </div>
        </div>
      </nav>

      {/* Phones: a tab bar along the bottom edge, in thumb's reach. */}
      <nav
        aria-label="Sections"
        className="fixed inset-x-0 bottom-0 z-50 border-t border-line bg-canvas/80 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl backdrop-saturate-[1.8] sm:hidden"
      >
        <div className="mx-auto grid h-18 max-w-md grid-cols-3">
          {SECTIONS.map((s, i) => {
            const on = i === activeIndex;
            return (
              <Link
                key={s.href}
                href={s.href}
                aria-current={on ? "page" : undefined}
                className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors duration-300 active:scale-95 ${
                  on ? "text-accent" : "text-ink-3"
                }`}
              >
                <s.Icon className={`size-6 transition-transform duration-500 ease-spring ${on ? "scale-110" : ""}`} />
                {s.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
