export function PageTitle({ title, subtitle, eyebrow }: { title: string; subtitle?: string; eyebrow?: string }) {
  return (
    <div className="mb-5 animate-reveal">
      {eyebrow && <div className="mb-1 text-xs font-semibold uppercase tracking-[0.18em] text-gold-300">{eyebrow}</div>}
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
      {subtitle && <p className="mt-1 text-sm text-white/55">{subtitle}</p>}
    </div>
  );
}
