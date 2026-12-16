import { ViewTransition } from "react";

// Every page sits in one of these, so moving between sections fades the old
// page out and slides the new one in (browsers without view transitions just
// switch instantly). The nav lives outside, so it stays perfectly still.
export default function Page({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition enter="page-enter" exit="page-exit" default="none">
      <main className="flex flex-1 flex-col">{children}</main>
    </ViewTransition>
  );
}

export function PageHeader({
  eyebrow,
  title,
  children,
  actions,
  size = "md",
}: {
  eyebrow: string;
  title: React.ReactNode;
  children?: React.ReactNode;
  actions?: React.ReactNode;
  size?: "md" | "lg";
}) {
  const step = (i: number) => ({ animationDelay: `${i * 90}ms` });
  return (
    <header
      className={`mx-auto flex w-full max-w-3xl flex-col items-center px-5 text-center ${
        size === "lg" ? "pb-14 pt-16 sm:pb-20 sm:pt-28" : "pb-10 pt-12 sm:pb-14 sm:pt-20"
      }`}
    >
      <p className="eyebrow animate-fade-up" style={step(0)}>
        {eyebrow}
      </p>
      <h1
        className={`mt-3 animate-fade-up font-semibold tracking-[-0.035em] text-ink ${
          size === "lg" ? "text-5xl leading-[1.05] sm:text-7xl" : "text-4xl leading-[1.08] sm:text-6xl"
        }`}
        style={step(1)}
      >
        {title}
      </h1>
      {children && (
        <p
          className={`mt-5 max-w-2xl animate-fade-up text-ink-2 ${size === "lg" ? "text-lg sm:text-xl" : "text-base sm:text-lg"}`}
          style={step(2)}
        >
          {children}
        </p>
      )}
      {actions && (
        <div className="mt-8 flex animate-fade-up flex-wrap items-center justify-center gap-x-6 gap-y-3" style={step(3)}>
          {actions}
        </div>
      )}
    </header>
  );
}
