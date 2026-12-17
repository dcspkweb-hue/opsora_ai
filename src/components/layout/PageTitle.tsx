export function PageTitle({ title, subtitle, eyebrow }: { title: string; subtitle?: string; eyebrow?: string }) {
  return (
    <div className="mb-5 flex items-stretch gap-3 animate-reveal">
      <span aria-hidden className="w-1 shrink-0 rounded-full bg-gradient-to-b from-gold-400 to-gold-600" />
      <div className="min-w-0">
        {eyebrow && <div className="mb-1 text-xs font-semibold uppercase tracking-[0.18em] text-gold-700">{eyebrow}</div>}
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-white/70">{subtitle}</p>}
      </div>
    </div>
  );
}
