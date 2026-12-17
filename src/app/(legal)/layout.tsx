import { SiteHeader } from "@/components/landing/SiteHeader";
import { SiteFooter } from "@/components/landing/SiteFooter";
import { legalPages } from "@/config/site";
import Link from "next/link";

export default function LegalLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <SiteHeader />
      <main className="px-3 pt-10 sm:px-6">
        <nav aria-label="Policies" className="mx-auto mb-6 flex max-w-3xl flex-wrap gap-2">
          {legalPages.map((p) => (
            <Link key={p.href} href={p.href} className="glass-inset rounded-full px-3 py-1.5 text-xs text-white/80 transition hover:text-gold-700">{p.label}</Link>
          ))}
        </nav>
        {children}
      </main>
      <SiteFooter />
    </>
  );
}
