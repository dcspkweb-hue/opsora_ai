import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Check, Fingerprint, Mail, Phone, ShieldCheck, Sparkles, UserCheck, Users2 } from "lucide-react";
import { SiteHeader } from "@/components/landing/SiteHeader";
import { SiteFooter } from "@/components/landing/SiteFooter";
import { HeroScreen } from "@/components/landing/HeroScreen";
import { ContactForm } from "@/components/landing/ContactForm";
import { NavIcon } from "@/components/layout/icons";
import { brand } from "@/config/brand";
import { landingModules, siteUrl } from "@/config/site";

export const metadata: Metadata = {
  title: { absolute: `${brand.product} | AI Workforce Management: Shifts, HR, Analytics & Training` },
  description: `${brand.product} is the AI operating system for your workforce: shift scheduling, biometric attendance, HR, analytics, training, communication and reviews in one platform.`,
  keywords: ["workforce management", "shift scheduling", "attendance software", "biometric attendance", "HR software", "employee training", "AI HR assistant", "Opsora AI", "Pakistan"],
  alternates: { canonical: "/" },
  openGraph: { type: "website", url: "/", siteName: brand.product, title: `${brand.product}: ${brand.tagline}`, description: brand.heroLine },
  twitter: { card: "summary_large_image", title: `${brand.product}: ${brand.tagline}`, description: brand.heroLine },
};

const steps = [
  { n: "01", title: "Create your workspace", text: "Sign up, add your company and branches, and invite managers and employees by email." },
  { n: "02", title: "Connect your team", text: "Import people, build rosters and link biometric devices so attendance flows in automatically." },
  { n: "03", title: "Let Ora help", text: "Get briefings, free-staff suggestions and answers about your data, then approve with one click." },
];

const stats = [
  { icon: Users2, value: "6", label: "connected modules" },
  { icon: Fingerprint, value: "ZKTeco", label: "biometric sync" },
  { icon: ShieldCheck, value: "Role-based", label: "access and audit logs" },
  { icon: Sparkles, value: "Ora", label: "agentic AI copilot" },
];

const plans = [
  { name: "Starter", for: "Small teams and single branches", points: ["Shifts & attendance", "People directory & leave", "Connect announcements", "Email support"], featured: false },
  { name: "Growth", for: "Multi-branch businesses", points: ["Everything in Starter", "Insights & Pulse reviews", "Academy training", "Biometric device sync", "Ora AI copilot"], featured: true },
  { name: "Enterprise", for: "Large and regulated organisations", points: ["Everything in Growth", "Custom roles & branches", "Priority onboarding", "Dedicated account manager"], featured: false },
];

const faqs = [
  { q: "How do I subscribe to Opsora AI?", a: "Send us the contact form on this page or call us. Our team will understand your needs, recommend a plan and set up your workspace." },
  { q: "Does Opsora AI work with biometric attendance devices?", a: "Yes. A small local agent reads punches from ZKTeco devices and sends them securely to Opsora, where they become attendance records." },
  { q: "Who can see what?", a: "Access is role-based. Owners and admins see the whole company, managers see their branches, and employees see their own information. Important changes are written to an audit log." },
  { q: "What can Ora do?", a: "Ora answers questions about your shifts, attendance, leave and people, and can prepare actions such as approving leave or filling open shifts. Nothing changes until you confirm." },
  { q: "Is my data private?", a: "Each company's data is isolated, passwords are hashed and sessions are protected. Read our Security and Privacy policies for the details." },
];

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "Organization", name: brand.company, url: siteUrl, logo: `${siteUrl}${brand.logo}`, email: brand.contact.email, telephone: brand.contact.phone },
    { "@type": "SoftwareApplication", name: brand.product, applicationCategory: "BusinessApplication", operatingSystem: "Web", description: brand.tagline, publisher: { "@type": "Organization", name: brand.company } },
    { "@type": "FAQPage", mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
  ],
};

const primaryBtn = "inline-flex items-center gap-2 rounded-xl bg-gold-400 px-6 py-3 font-semibold text-navy-900 shadow-[0_12px_32px_-10px_rgba(251,174,68,0.8)] transition hover:bg-gold-300";

export default function LandingPage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <div className="relative isolate overflow-x-clip">
        <div aria-hidden className="landing-bg absolute inset-0 -z-10" />
        <SiteHeader />
        <main>
          {/* Hero: deep navy, gold glow */}
          <section id="top" className="relative isolate -mt-[76px] overflow-hidden rounded-b-[2.5rem] pt-[76px] bg-[radial-gradient(120%_90%_at_50%_0%,#2d2968_0%,#17143a_55%,#0b0a1f_100%)] text-white [--color-white:#fffdf9] sm:rounded-b-[4rem]">
            <div aria-hidden className="hero-grid absolute inset-0 -z-10" />
            <div aria-hidden className="absolute -left-32 -top-32 -z-10 size-[34rem] rounded-full bg-[radial-gradient(circle,rgba(251,174,68,0.38),transparent_65%)] blur-2xl" />
            <div aria-hidden className="absolute -right-24 top-24 -z-10 size-[30rem] rounded-full bg-[radial-gradient(circle,rgba(111,104,180,0.5),transparent_65%)] blur-2xl" />
            <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] items-center gap-12 px-4 pb-28 pt-12 sm:px-6 sm:pt-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:pb-32 lg:pt-20">
              <div>
                <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-gold-300 ring-1 ring-white/20 backdrop-blur animate-reveal">
                  <Sparkles size={14} /> {brand.product} · by {brand.companyShort}
                </p>
                <h1 className="mt-6 text-balance text-4xl font-bold leading-[1.04] tracking-tight sm:text-6xl animate-reveal [animation-delay:100ms]">
                  The AI operating system for your <span className="text-gradient-gold-light">workforce</span>
                </h1>
                <p className="mt-6 max-w-xl text-lg leading-relaxed text-white/75 animate-reveal [animation-delay:200ms]">
                  {brand.heroLine} Schedule shifts, track attendance, manage people, train and communicate, all guided by {brand.assistant}, your AI copilot.
                </p>
                <div className="mt-9 flex flex-wrap items-center gap-3 animate-reveal [animation-delay:300ms]">
                  <Link href="/register" className="inline-flex items-center gap-2 rounded-xl bg-gold-400 px-7 py-3.5 font-semibold text-navy-900 shadow-[0_16px_40px_-12px_rgba(251,174,68,0.9)] transition hover:-translate-y-0.5 hover:bg-gold-300">Get started <ArrowRight size={18} /></Link>
                  <Link href="/login" className="rounded-xl bg-white/10 px-7 py-3.5 font-semibold text-white ring-1 ring-white/30 backdrop-blur transition hover:bg-white/20 hover:ring-white/60">Login</Link>
                  <a href="#contact" className="px-2 py-3 text-sm font-semibold text-gold-300 underline-offset-4 transition hover:text-gold-200 hover:underline">Talk to our team</a>
                </div>
                <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-white/70 animate-reveal [animation-delay:400ms]">
                  {["6 modules, one login", "Biometric attendance sync", "Role-based access"].map((t) => (
                    <li key={t} className="inline-flex items-center gap-2"><Check size={15} className="text-gold-400" />{t}</li>
                  ))}
                </ul>
              </div>
              <HeroScreen />
            </div>
          </section>

          {/* Stats strip, overlapping the hero edge */}
          <section aria-label="Highlights" className="relative z-10 mx-auto -mt-14 max-w-6xl px-4 sm:px-6">
            <ul className="grid grid-cols-2 gap-2 rounded-3xl bg-silk p-3 shadow-[0_30px_70px_-30px_rgba(40,36,95,0.55)] ring-1 ring-navy-700/10 md:grid-cols-4">
              {stats.map(({ icon: Icon, value, label }) => (
                <li key={label} className="flex items-center gap-3 rounded-2xl px-3 py-3">
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-navy-600 to-navy-800 text-gold-400 shadow-md"><Icon size={19} /></span>
                  <span className="leading-tight"><b className="block font-display text-sm sm:text-base">{value}</b><span className="text-xs text-white/65">{label}</span></span>
                </li>
              ))}
            </ul>
          </section>

          {/* Modules */}
          <section id="modules" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-16 sm:px-6">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gold-700">Modules</p>
              <h2 className="mt-2 text-balance text-3xl font-bold sm:text-4xl">Everything your people operations need</h2>
              <p className="mt-3 text-white/80">Six connected modules share one database, so a shift, a leave request or a course result is never entered twice.</p>
            </div>
            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {landingModules.map((m, i) => (
                <article key={m.key} className="group relative overflow-hidden rounded-3xl bg-silk/90 p-6 shadow-[0_20px_50px_-32px_rgba(40,36,95,0.55)] ring-1 ring-navy-700/10 backdrop-blur transition duration-300 before:absolute before:inset-x-0 before:top-0 before:h-1 before:bg-gradient-to-r before:from-gold-400 before:via-gold-500 before:to-navy-500 hover:-translate-y-1.5 hover:shadow-[0_30px_60px_-30px_rgba(40,36,95,0.6)] hover:ring-gold-500/60 animate-reveal" style={{ animationDelay: `${i * 80}ms` }}>
                  <span className="grid size-11 place-items-center rounded-2xl bg-navy-700 text-gold-400 transition group-hover:bg-gold-400 group-hover:text-navy-900"><NavIcon name={m.icon} size={22} /></span>
                  <h3 className="mt-4 text-lg font-semibold">{m.name}</h3>
                  <p className="text-xs uppercase tracking-wider text-white/65">{m.label}</p>
                  <p className="mt-3 text-sm text-white/80">{m.blurb}</p>
                  <ul className="mt-4 space-y-1.5 text-sm text-white/70">
                    {m.points.map((p) => <li key={p} className="flex items-center gap-2"><Check size={13} className="text-gold-600" />{p}</li>)}
                  </ul>
                </article>
              ))}
            </div>
          </section>

          {/* Ora (navy band) */}
          <section id="ora" className="relative scroll-mt-24 overflow-hidden bg-[linear-gradient(135deg,#28245f,#13112f)] py-20 text-silk">
            <div aria-hidden className="absolute -right-24 -top-24 size-[28rem] rounded-full bg-[radial-gradient(circle,rgba(251,174,68,0.35),transparent_65%)]" />
            <div aria-hidden className="absolute -bottom-32 -left-24 size-[30rem] rounded-full bg-[radial-gradient(circle,rgba(111,104,180,0.45),transparent_65%)]" />
            <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gold-300">Meet {brand.assistant}</p>
                <h2 className="mt-2 text-balance text-3xl font-bold sm:text-4xl">An AI agent that knows your operations</h2>
                <p className="mt-3 text-silk/75">Ask in plain language. {brand.assistant} checks your shifts, attendance and leave, finds the answer and prepares the next step, always within what your role is allowed to see and do.</p>
                <ul className="mt-6 space-y-2.5 text-sm text-silk/80">
                  {["Looks things up across modules, not just one screen", "Prepares actions like approving leave or filling open shifts", "Nothing changes until you press Confirm", "Press Ctrl+K anywhere to search or ask"].map((t) => (
                    <li key={t} className="flex items-center gap-2"><Check size={15} className="shrink-0 text-gold-400" />{t}</li>
                  ))}
                </ul>
              </div>
              <div className="space-y-3 rounded-3xl bg-silk/[0.07] p-5 text-sm ring-1 ring-silk/15 backdrop-blur">
                <p className="ml-auto w-fit max-w-[88%] rounded-2xl rounded-br-sm bg-gold-400 px-4 py-2 font-medium text-navy-900">Fill tomorrow&apos;s open shifts in Karachi.</p>
                <ul className="flex flex-wrap gap-1.5 text-[11px]">
                  {["Looked at the shift roster", "Looked for free staff"].map((s) => <li key={s} className="inline-flex items-center gap-1 rounded-full bg-silk/10 px-2.5 py-1 text-silk/80"><Check size={11} className="text-emerald-400" />{s}</li>)}
                </ul>
                <p className="max-w-[92%] rounded-2xl rounded-bl-sm bg-silk/10 px-4 py-2.5 text-silk/90"><span className="mb-1 flex items-center gap-1 text-xs text-gold-300"><Sparkles size={12} /> {brand.assistant}</span>Two open shifts found, and three people are free. I prepared an assignment for you to confirm.</p>
                <div className="rounded-2xl border border-gold-400/60 bg-gold-400/10 p-3">
                  <p className="flex items-start gap-2 font-medium"><UserCheck size={15} className="mt-0.5 shrink-0 text-gold-400" />Assign Ayesha Khan to Karachi · Morning · 09:00</p>
                  <div className="mt-2.5 flex gap-2"><span className="rounded-full bg-gold-400 px-3.5 py-1.5 text-xs font-bold text-navy-900">Confirm</span><span className="rounded-full px-3.5 py-1.5 text-xs font-semibold text-silk/70">Dismiss</span></div>
                </div>
              </div>
            </div>
          </section>

          {/* How it works */}
          <section id="how" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-16 sm:px-6">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gold-700">How it works</p>
              <h2 className="mt-2 text-3xl font-bold sm:text-4xl">Up and running in three steps</h2>
            </div>
            <ol className="mt-10 grid gap-4 md:grid-cols-3">
              {steps.map((s) => (
                <li key={s.n} className="rounded-3xl bg-silk/85 p-6 shadow-[0_20px_50px_-32px_rgba(40,36,95,0.55)] ring-1 ring-navy-700/10 backdrop-blur">
                  <span className="font-display text-4xl font-bold text-gradient-gold">{s.n}</span>
                  <h3 className="mt-3 text-lg font-semibold">{s.title}</h3>
                  <p className="mt-2 text-sm text-white/80">{s.text}</p>
                </li>
              ))}
            </ol>
          </section>

          {/* Plans */}
          <section id="plans" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-16 sm:px-6">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gold-700">Plans</p>
              <h2 className="mt-2 text-balance text-3xl font-bold sm:text-4xl">A subscription that fits your team</h2>
              <p className="mt-3 text-white/80">Tell us about your business and we will recommend the right plan and set everything up with you.</p>
            </div>
            <div className="mt-10 grid gap-4 md:grid-cols-3">
              {plans.map((p) => (
                <article key={p.name} className={p.featured ? "relative rounded-3xl bg-[linear-gradient(160deg,#28245f,#1c1946)] p-7 text-silk shadow-[0_30px_60px_-30px_rgba(40,36,95,0.8)]" : "rounded-3xl bg-silk/90 p-7 shadow-[0_20px_50px_-32px_rgba(40,36,95,0.55)] ring-1 ring-navy-700/10"}>
                  {p.featured && <span className="absolute right-5 top-5 rounded-full bg-gold-400 px-3 py-1 text-[11px] font-bold text-navy-900">Most popular</span>}
                  <h3 className="text-xl font-bold">{p.name}</h3>
                  <p className={p.featured ? "mt-1 text-sm text-silk/70" : "mt-1 text-sm text-white/70"}>{p.for}</p>
                  <ul className="mt-5 space-y-2 text-sm">
                    {p.points.map((x) => <li key={x} className="flex items-center gap-2"><Check size={14} className="shrink-0 text-gold-500" />{x}</li>)}
                  </ul>
                  <a href="#contact" className={p.featured ? "mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gold-400 px-5 py-3 text-sm font-semibold text-navy-900 transition hover:bg-gold-300" : "mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-navy-700 px-5 py-3 text-sm font-semibold text-silk transition hover:bg-navy-600"}>Contact us <ArrowRight size={15} /></a>
                </article>
              ))}
            </div>
          </section>

          {/* Contact */}
          <section id="contact" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-16 sm:px-6">
            <div className="grid items-start gap-8 rounded-[2rem] bg-[linear-gradient(135deg,#28245f,#1c1946)] p-6 text-silk shadow-[0_30px_70px_-30px_rgba(40,36,95,0.8)] sm:p-10 lg:grid-cols-[0.8fr_1.2fr]">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gold-300">Contact us</p>
                <h2 className="mt-2 text-balance text-3xl font-bold sm:text-4xl">Ready to subscribe? Let&apos;s talk.</h2>
                <p className="mt-3 text-silk/75">Fill in the form and our team will contact you to understand your needs, recommend a plan and onboard your company.</p>
                <ul className="mt-6 space-y-3 text-sm">
                  <li><a href={`mailto:${brand.contact.email}`} className="inline-flex items-center gap-3 transition hover:text-gold-300"><span className="grid size-9 place-items-center rounded-xl bg-silk/10"><Mail size={16} /></span>{brand.contact.email}</a></li>
                  <li><a href={`tel:${brand.contact.phone}`} className="inline-flex items-center gap-3 transition hover:text-gold-300"><span className="grid size-9 place-items-center rounded-xl bg-silk/10"><Phone size={16} /></span>{brand.contact.phone}</a></li>
                </ul>
                <p className="mt-6 text-xs text-silk/55">We usually reply within one working day.</p>
              </div>
              <ContactForm />
            </div>
          </section>

          {/* FAQ */}
          <section id="faq" className="mx-auto max-w-3xl scroll-mt-24 px-4 py-12 sm:px-6">
            <h2 className="text-center text-3xl font-bold">Frequently asked questions</h2>
            <div className="mt-8 space-y-3">
              {faqs.map((f) => (
                <details key={f.q} className="group rounded-2xl bg-silk/90 px-5 py-4 shadow-sm ring-1 ring-navy-700/10 open:ring-gold-500/60">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold [&::-webkit-details-marker]:hidden">
                    {f.q}
                    <span aria-hidden className="grid size-6 shrink-0 place-items-center rounded-full bg-navy-700/10 text-lg leading-none transition group-open:rotate-45 group-open:bg-gold-400">+</span>
                  </summary>
                  <p className="mt-3 text-sm text-white/80">{f.a}</p>
                </details>
              ))}
            </div>
          </section>
        </main>
        <SiteFooter />
      </div>
    </>
  );
}
