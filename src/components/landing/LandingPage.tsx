import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  BellRing,
  Building2,
  CalendarClock,
  CheckCircle2,
  Cloud,
  Fingerprint,
  GraduationCap,
  HeartHandshake,
  KeyRound,
  Megaphone,
  Network,
  Radio,
  ScrollText,
  ShieldCheck,
  Sparkles,
  Users,
  Wifi,
} from "lucide-react";
import type { ComponentType, ReactNode } from "react";
import { brand, modules } from "@/config/brand";
import { Logo } from "@/components/brand/Logo";
import { cn } from "@/lib/utils";

type Icon = ComponentType<{ className?: string; strokeWidth?: number }>;

const AUTH_HREF = "/login";

const goldCta =
  "inline-flex items-center justify-center gap-2 rounded-full bg-gold-400 px-6 py-3 text-sm font-semibold text-navy-900 shadow-[0_10px_30px_-10px_rgba(251,174,68,0.8)] transition hover:bg-gold-300 active:scale-[0.97]";
const glassCta =
  "glass-strong inline-flex items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-semibold text-white transition hover:bg-white/15 active:scale-[0.97]";

const nav = [
  { href: "#modules", label: "Modules" },
  { href: "#attendance", label: "Attendance" },
  { href: "#ora", label: "Ora AI" },
  { href: "#security", label: "Security" },
];

const moduleCards: { key: keyof typeof modules; icon: Icon; text: string }[] = [
  { key: "shifts", icon: CalendarClock, text: "Weekly rosters, open-shift filling, and clock-in from web, mobile or biometric machines." },
  { key: "people", icon: Users, text: "Employee directory, profiles, documents, job descriptions and leave approvals." },
  { key: "insights", icon: BarChart3, text: "Attendance trends, branch leaderboards, lateness and labour cost, all live." },
  { key: "academy", icon: GraduationCap, text: "Courses, lessons, graded quizzes and certificates for every branch." },
  { key: "connect", icon: Megaphone, text: "Announcements with read receipts, acknowledgements and comments." },
  { key: "pulse", icon: HeartHandshake, text: "Goals, reviews, review cycles and team sentiment, in one place." },
];

const facts = [
  { value: "6", label: "connected modules" },
  { value: "3", label: "ways to connect attendance machines" },
  { value: "1", label: "central, multi-branch database" },
  { value: "24/7", label: "Ora, your AI operations copilot" },
];

/** dark = navy glass, light = white, cream = soft gold. */
type Tone = "dark" | "light" | "cream";

const toneBg: Record<Tone, string> = {
  dark: "",
  light: "bg-white text-navy-900",
  cream: "bg-gold-50 text-navy-900",
};

/** Light cards for white/cream sections. */
const lightCard = "rounded-[1.5rem] border border-navy-900/10 bg-white shadow-[0_18px_40px_-24px_rgba(40,36,95,0.35)]";

/** Gold emphasis: gradient text on navy, a gold marker under navy text on white (readable). */
function Accent({ tone = "dark", children }: { tone?: Tone; children: ReactNode }) {
  if (tone === "dark") return <span className="text-gradient-gold">{children}</span>;
  return (
    <span className="bg-[linear-gradient(transparent_58%,var(--color-gold-300)_58%,var(--color-gold-400)_92%,transparent_92%)] px-1 text-navy-800">
      {children}
    </span>
  );
}

function Section({ id, tone = "dark", eyebrow, title, text, children }: { id?: string; tone?: Tone; eyebrow: string; title: ReactNode; text?: string; children: ReactNode }) {
  const dark = tone === "dark";
  return (
    <section id={id} className={cn("scroll-mt-16", toneBg[tone])}>
      <div className="mx-auto w-full max-w-6xl px-4 py-20 sm:px-6 lg:py-28">
        <div className="mx-auto max-w-2xl text-center">
          <p className={cn("text-xs font-semibold uppercase tracking-[0.2em]", dark ? "text-gold-300" : "text-gold-700")}>{eyebrow}</p>
          <h2 className={cn("mt-3 text-3xl font-bold tracking-tight sm:text-4xl", !dark && "text-navy-800")}>{title}</h2>
          {text && <p className={cn("mt-4 text-base leading-relaxed sm:text-lg", dark ? "text-white/65" : "text-navy-900/65")}>{text}</p>}
        </div>
        <div className="mt-12 lg:mt-16">{children}</div>
      </div>
    </section>
  );
}

function IconBadge({ icon: I, tone = "dark", className }: { icon: Icon; tone?: Tone; className?: string }) {
  return (
    <span
      className={cn(
        "grid size-11 shrink-0 place-items-center rounded-2xl border",
        tone === "dark" ? "border-gold-400/30 bg-gold-400/10 text-gold-300" : "border-gold-300 bg-gold-100 text-gold-700",
        className,
      )}
    >
      <I className="size-5" strokeWidth={1.8} />
    </span>
  );
}

/* ---------------------------------------------------------------- header */

function Header() {
  return (
    <header className="sticky top-0 z-40 border-b border-gold-400/15 bg-navy-950/85 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" aria-label={`${brand.product} home`}>
          <Logo />
        </Link>
        <nav aria-label="Sections" className="hidden items-center gap-1 md:flex">
          {nav.map((n) => (
            <a key={n.href} href={n.href} className="rounded-full px-3 py-2 text-sm text-white/65 transition hover:bg-white/10 hover:text-white">
              {n.label}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <Link href={AUTH_HREF} className="hidden rounded-full px-4 py-2 text-sm font-semibold text-white/75 transition hover:bg-white/10 hover:text-white sm:inline-flex">
            Sign in
          </Link>
          <Link href={AUTH_HREF} className={cn(goldCta, "px-4 py-2")}>
            Get Started
          </Link>
        </div>
      </div>
    </header>
  );
}

/* ---------------------------------------------------------------- hero */

function ProductPreview() {
  const bars = [62, 74, 58, 81, 77, 88, 92];
  const days = ["M", "T", "W", "T", "F", "S", "S"];
  const feed = [
    { who: "PIN 4", where: "Head Office · K40", what: "Clock-in", tone: "text-success" },
    { who: "PIN 8", where: "Head Office · K40", what: "Clock-in", tone: "text-success" },
    { who: "Web", where: "Gulberg branch", what: "Clock-out", tone: "text-gold-300" },
  ];

  return (
    <div className="relative animate-reveal [animation-delay:250ms]" aria-hidden>
      <div className="absolute -inset-6 -z-10 rounded-[2.5rem] bg-gold-400/10 blur-3xl" />
      <div className="glass rounded-[1.75rem] p-4 sm:p-5">
        <div className="flex items-center justify-between">
          <div className="flex gap-1.5">
            <span className="size-2.5 rounded-full bg-white/20" />
            <span className="size-2.5 rounded-full bg-white/20" />
            <span className="size-2.5 rounded-full bg-white/20" />
          </div>
          <span className="rounded-full border border-success/30 bg-success/10 px-2.5 py-0.5 text-[11px] font-medium text-success">● Live</span>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2.5">
          {[
            { k: "On shift", v: "128" },
            { k: "Attendance", v: "94%" },
            { k: "Late today", v: "3" },
          ].map((s) => (
            <div key={s.k} className="glass-inset rounded-2xl p-3">
              <p className="text-[11px] text-white/50">{s.k}</p>
              <p className="mt-1 font-display text-xl font-bold">{s.v}</p>
            </div>
          ))}
        </div>

        <div className="glass-inset mt-2.5 rounded-2xl p-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-white/70">Attendance this week</p>
            <p className="text-[11px] text-white/40">all branches</p>
          </div>
          <div className="mt-3 flex h-24 items-end gap-2">
            {bars.map((h, i) => (
              <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                <div
                  className={cn("w-full rounded-t-md", i === bars.length - 1 ? "bg-gold-400" : "bg-white/25")}
                  style={{ height: `${h}%` }}
                />
                <span className="text-[10px] text-white/40">{days[i]}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="glass-inset mt-2.5 rounded-2xl p-3">
          <p className="text-xs font-medium text-white/70">Live punches</p>
          <ul className="mt-2 space-y-1.5">
            {feed.map((f, i) => (
              <li key={i} className="flex items-center justify-between rounded-xl bg-white/[0.04] px-2.5 py-2 text-xs">
                <span className="flex items-center gap-2">
                  <Fingerprint className="size-3.5 text-gold-300" />
                  <span className="font-medium">{f.who}</span>
                  <span className="hidden text-white/45 sm:inline">{f.where}</span>
                </span>
                <span className={f.tone}>{f.what}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="glass-strong absolute left-6 top-full -mt-3 hidden max-w-[17rem] rounded-2xl border-gold-400/30 p-3 shadow-[0_20px_40px_-20px_rgba(0,0,0,0.8)] sm:block lg:-left-8">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-gold-300">
          <Sparkles className="size-3.5" /> Ora
        </p>
        <p className="mt-1 text-xs leading-relaxed text-white/80">2 shifts at Gulberg are uncovered tomorrow. Want me to offer them to available staff?</p>
      </div>
    </div>
  );
}

function Hero() {
  return (
    <section className="mx-auto grid w-full max-w-6xl items-center gap-14 px-4 pb-20 pt-14 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:pb-28 lg:pt-20">
      <div className="animate-reveal">
        <span className="glass-strong inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium text-white/80">
          <Sparkles className="size-3.5 text-gold-300" />
          AI workforce platform by {brand.companyShort}
        </span>
        <h1 className="mt-6 text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
          The AI operating system for your <span className="text-gradient-gold">workforce.</span>
        </h1>
        <p className="mt-5 max-w-xl text-lg leading-relaxed text-white/70">
          {brand.heroLine} Shifts, attendance, HR, training, communication and reviews, all run from one place, with an AI copilot that watches every branch for you.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Link href={AUTH_HREF} className={goldCta}>
            Get Started <ArrowRight className="size-4" />
          </Link>
          <a href="#modules" className={glassCta}>
            Explore the platform
          </a>
        </div>
        <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-white/60">
          {["Multi-branch, multi-company", "Biometric machine ready", "Role-based access"].map((t) => (
            <li key={t} className="flex items-center gap-2">
              <CheckCircle2 className="size-4 text-gold-400" /> {t}
            </li>
          ))}
        </ul>
      </div>
      <ProductPreview />
    </section>
  );
}

/* ---------------------------------------------------------------- sections */

function Facts() {
  return (
    <div className="bg-[linear-gradient(100deg,var(--color-gold-300),var(--color-gold-400)_45%,var(--color-gold-500))] text-navy-900">
      <dl className="mx-auto grid w-full max-w-6xl grid-cols-2 divide-navy-900/15 px-4 sm:px-6 lg:grid-cols-4 lg:divide-x">
        {facts.map((f) => (
          <div key={f.label} className="px-4 py-8 text-center">
            <dt className="sr-only">{f.label}</dt>
            <dd className="font-display text-3xl font-bold text-navy-800 sm:text-4xl">{f.value}</dd>
            <dd className="mt-1 text-sm font-medium text-navy-900/75">{f.label}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Modules() {
  return (
    <Section
      id="modules"
      tone="light"
      eyebrow="One platform"
      title={<>Six modules. <Accent tone="light">One system.</Accent></>}
      text="Every module shares the same people, branches and roles, so nothing is entered twice and every report is complete."
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {moduleCards.map(({ key, icon, text }) => (
          <article key={key} className={cn(lightCard, "group p-6 transition hover:-translate-y-1 hover:border-gold-400")}>
            <IconBadge icon={icon} tone="light" className="transition group-hover:bg-gold-400 group-hover:text-navy-900" />
            <h3 className="mt-5 text-lg font-semibold text-navy-800">{modules[key].name}</h3>
            <p className="text-xs font-semibold uppercase tracking-wider text-gold-700">{modules[key].label}</p>
            <p className="mt-3 text-sm leading-relaxed text-navy-900/65">{text}</p>
          </article>
        ))}
      </div>
    </Section>
  );
}

function Attendance() {
  const ways: { icon: Icon; title: string; tag: string; text: string }[] = [
    { icon: Wifi, title: "Local Agent", tag: "LAN polling", text: "For machines like the ZKTeco K40. A small agent at the branch reads the machine and sends punches securely, even after an internet outage." },
    { icon: Radio, title: "ADMS", tag: "Device push", text: "Machines with a Cloud Server setting send punches straight to Opsora. They are recognised by serial number." },
    { icon: Cloud, title: "Cloud", tag: "Vendor integration", text: "For machines that only talk to their maker's cloud, a connector pulls punches on your schedule." },
  ];

  return (
    <Section
      id="attendance"
      eyebrow="Biometric attendance"
      title={<>Every attendance machine, <Accent>one live roster.</Accent></>}
      text="Fingerprint, card and face machines feed the same attendance as web and mobile clock-ins, with lateness checked against each employee's shift."
    >
      <div className="grid gap-4 lg:grid-cols-3">
        {ways.map((w, i) => (
          <article key={w.title} className="glass rounded-[1.5rem] p-6 animate-reveal" style={{ animationDelay: `${i * 80}ms` }}>
            <div className="flex items-center justify-between">
              <IconBadge icon={w.icon} />
              <span className="glass-inset rounded-full px-3 py-1 text-[11px] font-medium text-white/60">{w.tag}</span>
            </div>
            <h3 className="mt-5 text-lg font-semibold">{w.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-white/65">{w.text}</p>
          </article>
        ))}
      </div>

      <div className="glass-inset mt-4 flex flex-col items-center justify-center gap-3 rounded-[1.5rem] p-5 text-sm text-white/70 sm:flex-row sm:gap-4">
        {["Machine punch", "Secure ingest", "Original log kept", "Clock-in / clock-out"].map((step, i, all) => (
          <span key={step} className="flex items-center gap-3 sm:gap-4">
            <span className="rounded-full bg-white/[0.06] px-3 py-1.5 font-medium">{step}</span>
            {i < all.length - 1 && <ArrowRight className="size-4 rotate-90 text-gold-400 sm:rotate-0" />}
          </span>
        ))}
      </div>
    </Section>
  );
}

function Ora() {
  const points = [
    "Answers questions in plain language using live data from your workspace",
    "Spots uncovered shifts, late arrivals and pending leave before they become problems",
    "Only shows each person what their role is allowed to see",
  ];

  return (
    <Section
      id="ora"
      tone="cream"
      eyebrow={`Meet ${brand.assistant}`}
      title={<>An AI copilot that <Accent tone="cream">knows your operations.</Accent></>}
    >
      <div className="grid items-center gap-10 lg:grid-cols-2">
        <ul className="space-y-4">
          {points.map((p) => (
            <li key={p} className={cn(lightCard, "flex gap-4 rounded-[1.25rem] p-5")}>
              <Sparkles className="mt-0.5 size-5 shrink-0 text-gold-600" />
              <span className="text-navy-900/80">{p}</span>
            </li>
          ))}
        </ul>

        <div className="rounded-[1.75rem] bg-navy-800 p-5 text-white shadow-[0_30px_60px_-30px_rgba(40,36,95,0.7)]" aria-hidden>
          <div className="flex items-center gap-3 border-b border-white/10 pb-4">
            <span className="grid size-9 place-items-center rounded-full bg-gold-400 text-navy-900">
              <Sparkles className="size-4" />
            </span>
            <div>
              <p className="text-sm font-semibold">{brand.assistant}</p>
              <p className="text-xs text-white/50">Operations copilot</p>
            </div>
          </div>
          <div className="mt-4 space-y-3 text-sm">
            <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-gold-400/90 px-4 py-2.5 text-navy-900">Who was late at Head Office today?</p>
            <p className="glass-inset w-fit max-w-[90%] rounded-2xl rounded-bl-md px-4 py-2.5 leading-relaxed text-white/85">
              3 people clocked in late at Head Office, about 12 minutes on average. 2 of them are on the morning shift. Want me to open their attendance?
            </p>
            <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-gold-400/90 px-4 py-2.5 text-navy-900">Yes, and show pending leave too.</p>
          </div>
        </div>
      </div>
    </Section>
  );
}

function Security() {
  const items: { icon: Icon; title: string; text: string }[] = [
    { icon: Building2, title: "Isolated per company", text: "Each company's data is kept separate, enforced in the application and in the database itself." },
    { icon: KeyRound, title: "Role-based access", text: "Owner, Admin, Manager and Employee roles, with managers limited to their own branches." },
    { icon: Fingerprint, title: "Signed device traffic", text: "Attendance machines authenticate, every upload is signed, and duplicates are ignored." },
    { icon: ScrollText, title: "Full audit trail", text: "Approvals, role changes and device changes are recorded with who did what, and when." },
  ];

  return (
    <Section
      id="security"
      tone="light"
      eyebrow="Built by a security company"
      title={<>Security is <Accent tone="light">the foundation.</Accent></>}
      text={`${brand.product} is built by ${brand.company}, with protection against data leaks and attacks in every layer.`}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {items.map((it) => (
          <article key={it.title} className={cn(lightCard, "flex gap-4 border-l-4 border-l-gold-400 p-6")}>
            <IconBadge icon={it.icon} tone="light" />
            <div>
              <h3 className="font-semibold text-navy-800">{it.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-navy-900/65">{it.text}</p>
            </div>
          </article>
        ))}
      </div>
    </Section>
  );
}

function Steps() {
  const steps: { icon: Icon; title: string; text: string }[] = [
    { icon: ShieldCheck, title: "Create your workspace", text: "Sign up, verify your email and add your company." },
    { icon: Network, title: "Add branches and people", text: "Invite your team, set roles, and connect your attendance machines." },
    { icon: BellRing, title: "Let Ora keep watch", text: "Run shifts, training and reviews, and get alerted when something needs you." },
  ];

  return (
    <Section eyebrow="Getting started" title="Up and running in three steps">
      <ol className="grid gap-4 md:grid-cols-3">
        {steps.map((s, i) => (
          <li key={s.title} className="glass relative rounded-[1.5rem] p-6">
            <span className="absolute right-5 top-4 font-display text-5xl font-bold text-gold-400/25">{i + 1}</span>
            <IconBadge icon={s.icon} />
            <h3 className="mt-5 font-semibold">{s.title}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-white/65">{s.text}</p>
          </li>
        ))}
      </ol>
    </Section>
  );
}

function FinalCta() {
  return (
    <section className="mx-auto w-full max-w-6xl px-4 py-20 sm:px-6">
      <div className="relative overflow-hidden rounded-[2rem] bg-[linear-gradient(120deg,var(--color-gold-300),var(--color-gold-400)_50%,var(--color-gold-500))] px-6 py-14 text-center text-navy-900 shadow-[0_30px_80px_-30px_rgba(251,174,68,0.7)] sm:px-12">
        <div className="pointer-events-none absolute -right-16 -top-16 size-56 rounded-full bg-white/25 blur-2xl" />
        <h2 className="relative text-3xl font-bold tracking-tight text-navy-800 sm:text-4xl">Ready to run every branch from one place?</h2>
        <p className="relative mx-auto mt-4 max-w-xl font-medium text-navy-900/75">{brand.tagline}</p>
        <div className="relative mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Link href={AUTH_HREF} className="inline-flex items-center justify-center gap-2 rounded-full bg-navy-800 px-6 py-3 text-sm font-semibold text-white shadow-[0_10px_30px_-10px_rgba(40,36,95,0.8)] transition hover:bg-navy-700 active:scale-[0.97]">
            Get Started <ArrowRight className="size-4" />
          </Link>
          <a href={`mailto:${brand.contact.email}`} className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold text-navy-800 transition hover:bg-gold-50 active:scale-[0.97]">
            Talk to us
          </a>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t-2 border-gold-400/60 bg-navy-950/70">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 text-sm text-white/55 sm:px-6 md:flex-row md:items-center md:justify-between">
        <Logo />
        <div className="flex flex-col gap-1 md:text-right">
          <p className="text-gold-300/80">{brand.motto}</p>
          <p>
            <a href={`mailto:${brand.contact.email}`} className="hover:text-white">{brand.contact.email}</a>
            <span className="mx-2 text-white/25">·</span>
            <a href={`tel:${brand.contact.phone}`} className="hover:text-white">{brand.contact.phone}</a>
          </p>
          <p>© {brand.company}</p>
        </div>
      </div>
    </footer>
  );
}

/** Public marketing page at "/". "Get Started" leads to the sign-in screen. */
export function LandingPage() {
  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip">
      <Header />
      <main className="flex-1">
        <Hero />
        <Facts />
        <Modules />
        <Attendance />
        <Ora />
        <Security />
        <Steps />
        <FinalCta />
      </main>
      <Footer />
    </div>
  );
}
