import { legalUpdated } from "@/config/site";

export type LegalSection = { title: string; body: (string | string[])[] };

/** Shared layout for the policy pages. Arrays in `body` render as bullet lists. */
export function LegalPage({ title, intro, sections }: { title: string; intro: string; sections: LegalSection[] }) {
  return (
    <article className="glass mx-auto max-w-3xl rounded-[2rem] p-8 sm:p-12">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gold-700">Legal</p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
      <p className="mt-2 text-sm text-white/65">Last updated: {legalUpdated}</p>
      <p className="mt-6 text-white/90">{intro}</p>
      {sections.map((s, i) => (
        <section key={s.title} className="mt-8">
          <h2 className="text-xl font-semibold">{i + 1}. {s.title}</h2>
          <div className="mt-3 space-y-3 text-sm leading-relaxed text-white/80">
            {s.body.map((b, j) =>
              Array.isArray(b) ? (
                <ul key={j} className="list-disc space-y-1.5 pl-5 marker:text-gold-600">
                  {b.map((li) => <li key={li}>{li}</li>)}
                </ul>
              ) : (
                <p key={j}>{b}</p>
              ),
            )}
          </div>
        </section>
      ))}
    </article>
  );
}
