"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { navigation } from "@/config/navigation";
import { modules } from "@/config/brand";
import { cn } from "@/lib/utils";
import { NavIcon } from "./icons";

const items = navigation.flatMap((g) => g.items).map((i) => ({ ...i, sub: i.module ? `${modules[i.module].name} · ${modules[i.module].label}` : "Workspace" }));

/** ⌘K / Ctrl+K command palette (the search pill from the reference design). */
export function CommandSearch() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setQ("");
        setSel(0);
        setOpen((v) => !v);
      }
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    if (open) setTimeout(() => input.current?.focus(), 10);
  }, [open]);
  const show = () => {
    setQ("");
    setSel(0);
    setOpen(true);
  };

  const results = useMemo(() => items.filter((i) => `${i.label} ${i.sub}`.toLowerCase().includes(q.toLowerCase())), [q]);
  const go = (href: string) => {
    setOpen(false);
    router.push(href);
  };

  return (
    <>
      <button onClick={show} className="glass-strong flex h-11 w-full max-w-sm items-center gap-3 rounded-full pl-4 pr-2 text-sm text-white/50 transition hover:text-white/80">
        <Search size={16} />
        <span className="flex-1 text-left">Search here…</span>
        <kbd className="glass-inset rounded-lg px-2 py-0.5 font-sans text-[11px] text-white/70">⌘K</kbd>
      </button>
      {open && (
        <div className="fixed inset-0 z-[60] grid place-items-start bg-navy-950/50 px-4 pt-[14vh] backdrop-blur-sm" onClick={() => setOpen(false)}>
          <div className="glass mx-auto w-full max-w-lg overflow-hidden rounded-3xl animate-reveal" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-3 border-b border-white/10 px-5 py-4">
              <Search size={18} className="text-gold-300" />
              <input
                ref={input}
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setSel(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") setSel((s) => Math.min(s + 1, results.length - 1));
                  if (e.key === "ArrowUp") setSel((s) => Math.max(s - 1, 0));
                  if (e.key === "Enter" && results[sel]) go(results[sel].href);
                }}
                placeholder="Jump to a module, page or action…"
                className="flex-1 bg-transparent text-sm text-white outline-none placeholder:text-white/40"
              />
            </div>
            <ul className="max-h-80 overflow-y-auto p-2">
              {results.map((r, i) => (
                <li key={r.href}>
                  <button onMouseEnter={() => setSel(i)} onClick={() => go(r.href)} className={cn("flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left", i === sel ? "bg-white/10" : "")}>
                    <span className="grid size-8 place-items-center rounded-full bg-white/10 text-gold-300">
                      <NavIcon name={r.icon} size={15} />
                    </span>
                    <span>
                      <span className="block text-sm font-medium">{r.label}</span>
                      <span className="block text-xs text-white/45">{r.sub}</span>
                    </span>
                  </button>
                </li>
              ))}
              {results.length === 0 && <li className="p-6 text-center text-sm text-white/40">No results</li>}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}
