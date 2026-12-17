import Link from "next/link";
import { Logo } from "@/components/brand/Logo";

const links = [
  { href: "/#modules", label: "Modules" },
  { href: "/#ora", label: "Ora AI" },
  { href: "/#plans", label: "Plans" },
  { href: "/#contact", label: "Contact" },
];

/** Floating navy glass bar. Works over the dark hero and over light pages. */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 px-3 pt-3 sm:px-6">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 rounded-2xl bg-navy-900/85 px-4 py-2.5 text-white shadow-[0_20px_50px_-20px_rgba(11,10,31,0.8)] ring-1 ring-white/10 backdrop-blur-xl [--color-white:#fffdf9]">
        <Link href="/" aria-label="Opsora AI home" className="min-w-0">
          <Logo compact className="sm:hidden" />
          <Logo light className="hidden sm:flex" />
        </Link>
        <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="rounded-lg px-3 py-2 text-sm font-medium text-white/75 transition hover:bg-white/10 hover:text-white">
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="flex shrink-0 items-center gap-2">
          <Link href="/login" className="rounded-xl px-4 py-2 text-sm font-semibold text-white ring-1 ring-white/30 transition hover:bg-white/10 hover:ring-white/60">
            Login
          </Link>
          <Link href="/register" className="rounded-xl bg-gold-400 px-4 py-2 text-sm font-semibold text-navy-900 shadow-[0_8px_24px_-8px_rgba(251,174,68,0.8)] transition hover:-translate-y-px hover:bg-gold-300">
            Get started
          </Link>
        </div>
      </div>
    </header>
  );
}
