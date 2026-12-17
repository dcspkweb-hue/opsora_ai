import Link from "next/link";
import { ArrowRight, ArrowUp, Mail, Phone } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { brand } from "@/config/brand";
import { copyrightYear, landingModules, legalPages } from "@/config/site";

export function SiteFooter() {
  return (
    <footer className="relative mt-20 overflow-hidden bg-[#0e0c26] text-white [--color-white:#fffdf9]">
      <div aria-hidden className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-gold-400 to-transparent" />
      <div aria-hidden className="absolute -top-40 left-1/2 size-[36rem] -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgba(251,174,68,0.18),transparent_65%)]" />

      <div className="relative mx-auto max-w-6xl px-4 pb-8 pt-16 sm:px-6">
        {/* closing call to action */}
        <div className="flex flex-col items-start justify-between gap-6 rounded-3xl bg-white/[0.06] p-6 ring-1 ring-white/10 sm:flex-row sm:items-center sm:p-8">
          <div>
            <h2 className="text-balance text-2xl font-bold sm:text-3xl">Run every team and branch from <span className="text-gradient-gold-light">one smart system</span></h2>
            <p className="mt-2 text-sm text-white/65">Create your workspace, or talk to us about a subscription.</p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-3 sm:flex-nowrap">
            <Link href="/register" className="inline-flex items-center gap-2 rounded-xl bg-gold-400 px-5 py-3 text-sm font-semibold text-navy-900 shadow-[0_12px_32px_-10px_rgba(251,174,68,0.8)] transition hover:-translate-y-px hover:bg-gold-300">Get started <ArrowRight size={16} /></Link>
            <Link href="/login" className="rounded-xl px-5 py-3 text-sm font-semibold ring-1 ring-white/30 transition hover:bg-white/10 hover:ring-white/60">Login</Link>
          </div>
        </div>

        <div className="mt-14 grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <Logo light />
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-white/60">{brand.tagline} {brand.heroLine}</p>
          </div>
          <nav aria-label="Modules">
            <h3 className="text-xs font-semibold uppercase tracking-[0.18em] text-gold-300">Modules</h3>
            <ul className="mt-4 space-y-2.5 text-sm text-white/70">
              {landingModules.map((m) => (
                <li key={m.key}><Link href="/#modules" className="transition hover:text-gold-300">{m.name}</Link></li>
              ))}
            </ul>
          </nav>
          <nav aria-label="Legal">
            <h3 className="text-xs font-semibold uppercase tracking-[0.18em] text-gold-300">Legal</h3>
            <ul className="mt-4 space-y-2.5 text-sm text-white/70">
              {legalPages.map((p) => (
                <li key={p.href}><Link href={p.href} className="transition hover:text-gold-300">{p.label}</Link></li>
              ))}
            </ul>
          </nav>
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-[0.18em] text-gold-300">Contact</h3>
            <ul className="mt-4 space-y-3 text-sm text-white/70">
              <li><a href={`mailto:${brand.contact.email}`} className="inline-flex items-center gap-2.5 break-all transition hover:text-gold-300"><Mail size={15} className="shrink-0 text-gold-400" />{brand.contact.email}</a></li>
              <li><a href={`tel:${brand.contact.phone}`} className="inline-flex items-center gap-2.5 transition hover:text-gold-300"><Phone size={15} className="shrink-0 text-gold-400" />{brand.contact.phone}</a></li>
              <li><Link href="/#contact" className="inline-flex items-center gap-1.5 font-semibold text-gold-300 transition hover:text-gold-200">Request a subscription <ArrowRight size={14} /></Link></li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-white/10 pt-6 text-xs text-white/50 sm:flex-row sm:items-center sm:justify-between">
          <p>© {copyrightYear} {brand.company}. All rights reserved.</p>
          <p className="text-gold-300">{brand.motto}</p>
          <a href="#top" className="inline-flex items-center gap-1.5 font-medium text-white/70 transition hover:text-gold-300">Back to top <ArrowUp size={13} /></a>
        </div>
      </div>
    </footer>
  );
}
