"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/* Helpers ---------------------------------------------------------------- */
type Pt = { x: number; y: number };
/** Smooth (Catmull-Rom → Bézier) path through points. */
function smoothPath(pts: Pt[]) {
  if (pts.length < 2) return "";
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    d += ` C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${p2.x} ${p2.y}`;
  }
  return d;
}
// function scale(values: number[], w: number, h: number, pad = { t: 16, r: 8, b: 24, l: 34 }) {
//   const min = Math.min(...values) * 0.9;
//   const max = Math.max(...values) * 1.05;
//   const x = (i: number) => pad.l + (i / (values.length - 1)) * (w - pad.l - pad.r);
//   const y = (v: number) => pad.t + (1 - (v - min) / (max - min)) * (h - pad.t - pad.b);
//   return { x, y, min, max, pad };
// }

function scale(
  values: number[],
  w: number,
  h: number,
  pad = { t: 16, r: 8, b: 24, l: 34 },
  /** Number of x positions. Defaults to values.length; pass it when `values` mixes several series. */
  count = values.length,
) {
  const finiteValues = values.filter(Number.isFinite);

  const rawMin = finiteValues.length
    ? Math.min(...finiteValues)
    : 0;

  const rawMax = finiteValues.length
    ? Math.max(...finiteValues)
    : 0;

  const min = rawMin === rawMax
    ? Math.min(0, rawMin)
    : rawMin * 0.9;

  const max = rawMin === rawMax
    ? rawMax + 1
    : rawMax * 1.05;

  const x = (i: number) =>
    pad.l +
    (count <= 1
      ? 0.5
      : i / (count - 1)) *
    (w - pad.l - pad.r);

  const y = (v: number) => {
    const safeValue = Number.isFinite(v) ? v : min;

    return (
      pad.t +
      (1 - (safeValue - min) / (max - min)) *
      (h - pad.t - pad.b)
    );
  };

  return { x, y, min, max, pad };
}

/* 1. Hatched area chart (the yellow striped chart in the video, in DCS gold) ---- */
export function HatchedAreaChart({ data, height = 220 }: { data: { label: string; attended: number; scheduled: number }[]; height?: number }) {
  const id = useId().replace(/:/g, "");
  // Draw at the card's real width so labels keep their size on phones (a fixed 640px viewBox shrinks them).
  const wrap = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(640);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setW(Math.max(280, Math.round(entry.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const vals = data.map((d) => d.attended);
  const s = scale([...vals, ...data.map((d) => d.scheduled)], w, height, undefined, data.length);
  const pts = vals.map((v, i) => ({ x: s.x(i), y: s.y(v) }));
  const sched = data.map((d, i) => ({ x: s.x(i), y: s.y(d.scheduled) }));
  const line = smoothPath(pts);
  const area = `${line} L ${pts.at(-1)!.x} ${height - s.pad.b} L ${pts[0].x} ${height - s.pad.b} Z`;
  const peak = pts.reduce((a, p, i) => (vals[i] > vals[a] ? i : a), 0);
  const ticks = [0, 0.33, 0.66, 1].map((t) => s.min + t * (s.max - s.min));

  return (
    <div ref={wrap} className="w-full">
    <svg viewBox={`0 0 ${w} ${height}`} className="h-auto w-full overflow-visible" role="img" aria-label="Attendance trend">
      <defs>
        <pattern id={`hatch-${id}`} width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(-40)">
          <rect width="9" height="9" fill="rgba(251,174,68,0.08)" />
          <line x1="0" y1="0" x2="0" y2="9" stroke="#FBAE44" strokeWidth="3.4" />
        </pattern>
        <linearGradient id={`fade-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="white" />
          <stop offset="1" stopColor="white" stopOpacity="0.15" />
        </linearGradient>
        <mask id={`m-${id}`}>
          <rect width={w} height={height} fill={`url(#fade-${id})`} />
        </mask>
        <clipPath id={`reveal-${id}`}>
          <rect x="0" y="0" height={height} width={w} className="origin-left animate-[grow_1.6s_cubic-bezier(0.65,0,0.35,1)_both]" style={{ transformBox: "fill-box" }} />
        </clipPath>
      </defs>
      <style>{`@keyframes grow{from{transform:scaleX(0)}to{transform:scaleX(1)}}`}</style>

      {ticks.map((t, i) => (
        <g key={i}>
          <line x1={s.pad.l} x2={w - s.pad.r} y1={s.y(t)} y2={s.y(t)} stroke="rgba(40,36,95,0.1)" strokeDasharray="3 5" />
          <text x={s.pad.l - 8} y={s.y(t) + 4} textAnchor="end" className="fill-white/60 text-[10px]">
            {Math.round(t)}
          </text>
        </g>
      ))}
      {data.map((d, i) => (
        <text key={d.label} x={s.x(i)} y={height - 4} textAnchor="middle" className="fill-white/65 text-[10px]">
          {d.label}
        </text>
      ))}

      <g clipPath={`url(#reveal-${id})`}>
        <path d={area} fill={`url(#hatch-${id})`} mask={`url(#m-${id})`} />
        <path d={smoothPath(sched)} fill="none" stroke="rgba(40,36,95,0.35)" strokeWidth="1.5" strokeDasharray="4 6" />
        <path d={line} fill="none" stroke="#FBAE44" strokeWidth="2.5" strokeLinecap="round" />
        {pts.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r={i === peak ? 5 : 2.5} fill={i === peak ? "#FBAE44" : "#fff"} stroke="#FBAE44" strokeWidth="1.5" />
        ))}
      </g>
      <g className="animate-reveal [animation-delay:1.4s]">
        <rect x={pts[peak].x - 26} y={pts[peak].y - 34} width="52" height="22" rx="11" fill="#28245F" />
        <text x={pts[peak].x} y={pts[peak].y - 19} textAnchor="middle" className="fill-silk text-[11px] font-semibold">
          {vals[peak]}
        </text>
      </g>
    </svg>
    </div>
  );
}

/* 2. Small overview line with a marker bubble -------------------------------- */
export function OverviewLine({ values, label, height = 150 }: { values: number[]; label: string; height?: number }) {
  const id = useId().replace(/:/g, "");
  const w = 320;
  const s = scale(values, w, height, { t: 26, r: 10, b: 10, l: 10 });
  const pts = values.map((v, i) => ({ x: s.x(i), y: s.y(v) }));
  const d = smoothPath(pts);
  const mi = Math.floor(values.length * 0.62);
  return (
    <svg viewBox={`0 0 ${w} ${height}`} className="h-full w-full" role="img" aria-label={label}>
      <defs>
        <linearGradient id={`g-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FBAE44" stopOpacity="0.35" />
          <stop offset="1" stopColor="#FBAE44" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${d} L ${pts.at(-1)!.x} ${height} L ${pts[0].x} ${height} Z`} fill={`url(#g-${id})`} className="animate-reveal [animation-delay:0.6s]" />
      <path d={d} fill="none" stroke="#FBAE44" strokeWidth="2.5" strokeLinecap="round" pathLength={1} strokeDasharray="1" style={{ ["--len" as string]: 1 }} className="animate-draw" />
      <line x1={pts[mi].x} x2={pts[mi].x} y1={pts[mi].y} y2={height} stroke="rgba(40,36,95,0.35)" strokeDasharray="3 4" />
      <circle cx={pts[mi].x} cy={pts[mi].y} r="5" fill="#fff" stroke="#28245F" strokeWidth="2" />
      <g className="animate-reveal [animation-delay:1.3s]">
        <rect x={pts[mi].x - 30} y={pts[mi].y - 30} width="60" height="20" rx="10" fill="#28245F" />
        <text x={pts[mi].x} y={pts[mi].y - 16} textAnchor="middle" className="fill-silk text-[10px] font-bold">
          {label}
        </text>
      </g>
    </svg>
  );
}

/* 3. Tilted "rose" share chart (the 3D pie from the video) -------------------- */
const roseColors = ["#FBAE44", "#6F68B4", "#F59A1F", "#4A4391", "#FCC979", "#9F99D4"];
export function RoseShareChart({ data }: { data: { name: string; value: number }[] }) {
  const [active, setActive] = useState<number | null>(null);
  const total = data.reduce((a, d) => a + d.value, 0);
  const max = Math.max(...data.map((d) => d.value));
  const sectors = useMemo(() => {
    const starts = data.map((_, i) => -Math.PI / 2 + (data.slice(0, i).reduce((a, d) => a + d.value, 0) / total) * Math.PI * 2);
    return data.map((d, i) => {
      const a0 = starts[i];
      const sweep = (d.value / total) * Math.PI * 2;
      const r = 62 + (d.value / max) * 58;
      const a1 = a0 + sweep;
      const large = sweep > Math.PI ? 1 : 0;
      const p = (a: number, rr: number) => `${150 + Math.cos(a) * rr} ${120 + Math.sin(a) * rr}`;
      const path = `M 150 120 L ${p(a0, r)} A ${r} ${r} 0 ${large} 1 ${p(a1, r)} Z`;
      return { ...d, path, color: roseColors[i % roseColors.length], mid: (a0 + a1) / 2, i };
    });
  }, [data, total, max]);

  return (
    <div className="flex h-full flex-col">
      <svg viewBox="0 0 300 220" className="mx-auto w-full max-w-[340px] flex-1" role="img" aria-label="Share of staff hours by branch">
        <g transform="translate(0 30) scale(1 0.72)">
          <ellipse cx="150" cy="128" rx="128" ry="128" fill="none" stroke="rgba(251,174,68,0.35)" strokeDasharray="2 6" />
          {sectors.map((s) => (
            <path
              key={s.name}
              d={s.path}
              fill={s.color}
              fillOpacity={active === null || active === s.i ? 0.85 : 0.25}
              stroke="rgba(40,36,95,0.35)"
              strokeWidth="1"
              onMouseEnter={() => setActive(s.i)}
              onMouseLeave={() => setActive(null)}
              className="origin-[150px_120px] cursor-pointer animate-[pop_0.9s_cubic-bezier(0.22,1,0.36,1)_both] transition-[fill-opacity]"
              style={{ animationDelay: `${0.3 + s.i * 0.12}s`, transform: active === s.i ? `translate(${Math.cos(s.mid) * 6}px, ${Math.sin(s.mid) * 6}px)` : undefined }}
            />
          ))}
        </g>
        <style>{`@keyframes pop{from{transform:scale(0) rotate(-25deg);opacity:0}to{transform:scale(1);opacity:1}}`}</style>
      </svg>
      <ul className="mt-2 grid grid-cols-3 gap-x-3 gap-y-1.5 text-xs">
        {sectors.map((s) => (
          <li key={s.name} className={cn("flex items-center gap-1.5 transition", active !== null && active !== s.i && "opacity-40")} onMouseEnter={() => setActive(s.i)} onMouseLeave={() => setActive(null)}>
            <span className="size-2 rounded-full" style={{ background: s.color }} />
            <span className="truncate text-white/80">{s.name}</span>
            <span className="ml-auto font-semibold">{s.value}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* 4. Weekly coverage bars ------------------------------------------------------ */
export function CoverageBars({ data }: { data: { label: string; value: number }[] }) {
  return (
    <div className="flex h-full items-end gap-2">
      {data.map((d, i) => (
        <div key={d.label} className="flex flex-1 flex-col items-center gap-1.5">
          <span className="text-[10px] font-semibold text-white/70">{d.value}%</span>
          <div className="glass-inset relative mx-auto h-24 w-full max-w-[64px] overflow-hidden rounded-2xl">
            <div
              className={cn("absolute inset-x-0 bottom-0 origin-bottom rounded-2xl animate-[rise_1s_cubic-bezier(0.22,1,0.36,1)_both]", d.value < 85 ? "bg-white/35" : "bg-gold-400")}
              style={{ height: `${d.value}%`, animationDelay: `${0.2 + i * 0.07}s` }}
            />
          </div>
          <span className="text-[10px] text-white/65">{d.label}</span>
        </div>
      ))}
      <style>{`@keyframes rise{from{transform:scaleY(0)}to{transform:scaleY(1)}}`}</style>
    </div>
  );
}
