"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import ReactModal from "react-modal";
import { featureForPath } from "@/config/features";
import { navigation } from "@/config/navigation";
import { modules } from "@/config/brand";
import { cn } from "@/lib/utils";
import { NavIcon } from "./icons";
import { useFeatureFlags } from "./FeatureFlags";

const items = navigation.flatMap((g) => g.items).map((i) => ({ ...i, sub: i.module ? `${modules[i.module].name} · ${modules[i.module].label}` : "Workspace" }));

/** ⌘K / Ctrl+K command palette (the search pill from the reference design). */
export function CommandSearch() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const { isOn, hasRole } = useFeatureFlags();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setQ("");
        setSel(0);
        setOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const show = () => {
    setQ("");
    setSel(0);
    setOpen(true);
  };

  const results = useMemo(
    () => items.filter((i) => isOn(featureForPath(i.href)) && (!i.managerOnly || hasRole("MANAGER")) && `${i.label} ${i.sub}`.toLowerCase().includes(q.toLowerCase())),
    [q, isOn, hasRole],
  );
  const go = (href: string) => {
    setOpen(false);
    router.push(href);
  };

  return (
    <>
      <button onClick={show} className="glass-strong flex h-11 w-full min-w-0 max-w-sm flex-1 items-center gap-3 rounded-full pl-4 pr-2 text-sm text-white/65 transition hover:text-white/90">
        <Search size={16} />
        <span className="flex-1 truncate text-left">Search here…</span>
        <kbd className="glass-inset hidden rounded-lg sm:block px-2 py-0.5 font-sans text-[11px] text-white/80">⌘K</kbd>
      </button>
      <ReactModal
        isOpen={open}
        onRequestClose={() => setOpen(false)}
        onAfterOpen={() => input.current?.focus()}
        contentLabel="Search"
        ariaHideApp={false}
        closeTimeoutMS={150}
        bodyOpenClassName="opsora-modal-open"
        overlayClassName="opsora-modal-overlay !place-items-start pt-[14vh]"
        className="opsora-modal glass mx-auto w-full max-w-lg overflow-hidden rounded-3xl outline-none"
      >
            <div className="flex items-center gap-3 border-b border-white/10 px-5 py-4">
              <Search size={18} className="text-gold-700" />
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
                className="flex-1 bg-transparent text-sm text-white outline-none placeholder:text-white/60"
              />
            </div>
            <ul className="max-h-80 overflow-y-auto p-2">
              {results.map((r, i) => (
                <li key={r.href}>
                  <button onMouseEnter={() => setSel(i)} onClick={() => go(r.href)} className={cn("flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left", i === sel ? "bg-white/10" : "")}>
                    <span className="grid size-8 place-items-center rounded-full bg-white/10 text-gold-700">
                      <NavIcon name={r.icon} size={15} />
                    </span>
                    <span>
                      <span className="block text-sm font-medium">{r.label}</span>
                      <span className="block text-xs text-white/65">{r.sub}</span>
                    </span>
                  </button>
                </li>
              ))}
              {results.length === 0 && <li className="p-6 text-center text-sm text-white/60">No results</li>}
            </ul>
      </ReactModal>
    </>
  );
}
