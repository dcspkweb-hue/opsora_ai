import type { ReactNode } from "react";
import { lastLegalUpdate } from "@/config/seo";
import { Footer, Header } from "./LandingPage";

export type LegalSection = { id: string; title: string; body: ReactNode };

/** Shared layout for the public policy pages: readable white page between the site header and footer. */
export function LegalPage({ title, intro, sections }: { title: string; intro: ReactNode; sections: LegalSection[] }) {
  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip">
      <Header />
      <main className="flex-1 bg-white text-navy-900">
        <div className="border-b border-gold-200 bg-gold-50">
          <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gold-700">Legal</p>
            <h1 className="mt-3 text-3xl font-bold tracking-tight text-navy-800 sm:text-4xl">{title}</h1>
            <p className="mt-3 text-sm text-navy-900/55">Last updated: {lastLegalUpdate}</p>
            <div className="mt-5 max-w-3xl text-base leading-relaxed text-navy-900/75">{intro}</div>
          </div>
        </div>

        <div className="mx-auto grid max-w-4xl gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[13rem_1fr]">
          <nav aria-label="On this page" className="hidden lg:block">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gold-700">On this page</p>
            <ol className="sticky top-24 mt-3 space-y-2 border-l-2 border-gold-200 pl-4 text-sm">
              {sections.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.id}`} className="text-navy-900/60 hover:text-navy-800">
                    {s.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          <article className="space-y-10">
            {sections.map((s, i) => (
              <section key={s.id} id={s.id} className="scroll-mt-24">
                <h2 className="text-xl font-bold text-navy-800">
                  <span className="mr-2 text-gold-600">{i + 1}.</span>
                  {s.title}
                </h2>
                <div className="mt-3 space-y-3 text-[15px] leading-relaxed text-navy-900/75 [&_a]:font-medium [&_a]:text-navy-700 [&_a]:underline [&_a]:decoration-gold-400 [&_a]:underline-offset-2 [&_li]:ml-5 [&_li]:list-disc [&_strong]:text-navy-800 [&_ul]:space-y-1.5">
                  {s.body}
                </div>
              </section>
            ))}
          </article>
        </div>
      </main>
      <Footer />
    </div>
  );
}
