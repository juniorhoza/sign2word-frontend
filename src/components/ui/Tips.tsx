import Reveal from "./Reveal";

// A row of short tips, each with an icon, that rise in as they scroll into view.
export default function Tips({
  title = "Tips for the best results",
  items,
}: {
  title?: string;
  items: { icon: React.ReactNode; title: string; body: React.ReactNode }[];
}) {
  return (
    <section className="mx-auto w-full max-w-6xl px-5 pb-16 pt-8 sm:pt-16">
      <Reveal>
        <h2 className="mb-8 text-center text-2xl font-semibold tracking-tight text-ink sm:text-3xl">{title}</h2>
      </Reveal>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {items.map((t, i) => (
          <Reveal key={t.title} delay={i * 110}>
            <div className="card h-full p-6 sm:p-7">
              <span className="grid size-11 place-items-center rounded-2xl bg-accent/10 text-accent">{t.icon}</span>
              <h3 className="mt-5 text-[17px] font-semibold tracking-tight text-ink">{t.title}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-ink-2">{t.body}</p>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
