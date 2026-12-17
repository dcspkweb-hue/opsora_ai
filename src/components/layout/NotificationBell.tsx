"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Bell, CheckCheck, Info, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

type Notice = { id: string; level: "high" | "medium" | "info"; title: string; detail: string; href: string; createdAt: string };

const SEEN_KEY = "opsora_notifications_seen";
const levelStyle = { high: "bg-red-400/10 text-red-300", medium: "bg-gold-400/20 text-gold-700", info: "bg-navy-700/10 text-navy-600" } as const;

function ago(iso: string) {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  if (m < 1440) return `${Math.round(m / 60)} h ago`;
  return `${Math.round(m / 1440)} d ago`;
}

/** Bell with an unread badge. Notifications come from /api/v1/notifications (role-scoped); "seen" is remembered per browser. */
export function NotificationBell() {
  const [items, setItems] = useState<Notice[] | null>(null);
  const [seen, setSeen] = useState(() => (typeof window === "undefined" ? 0 : Number(window.localStorage.getItem(SEEN_KEY) ?? 0)));
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/v1/notifications", { cache: "no-store" });
      if (!r.ok) throw new Error();
      const data = (await r.json()) as { notifications: Notice[] };
      setItems(data.notifications);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const t = setInterval(load, 60_000);
    const onFocus = () => void load();
    window.addEventListener("focus", onFocus);
    return () => {
      clearTimeout(first);
      clearInterval(t);
      window.removeEventListener("focus", onFocus);
    };
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const unread = (items ?? []).filter((n) => new Date(n.createdAt).getTime() > seen).length;
  const markAll = () => {
    const now = Date.now();
    localStorage.setItem(SEEN_KEY, String(now));
    setSeen(now);
  };

  return (
    <div className="relative">
      <button
        onClick={() => {
          setOpen((o) => !o);
          if (!open) void load();
        }}
        className="glass-strong relative grid size-11 place-items-center rounded-full"
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        aria-expanded={open}
        aria-haspopup="true"
      >
        <Bell size={17} />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid min-w-5 place-items-center rounded-full bg-gold-400 px-1 text-[10px] font-bold leading-5 text-navy-900 ring-2 ring-silk">{unread > 9 ? "9+" : unread}</span>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} aria-hidden />
          <div role="dialog" aria-label="Notifications" className="glass-strong fixed inset-x-3 top-[68px] z-50 max-h-[70dvh] overflow-hidden rounded-3xl !bg-silk/95 shadow-2xl animate-reveal sm:absolute sm:inset-x-auto sm:right-0 sm:top-[calc(100%+10px)] sm:w-[380px]">
            <header className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <h2 className="text-sm font-semibold">Notifications</h2>
              <button onClick={markAll} disabled={!unread} className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-gold-700 transition hover:bg-gold-400/15 disabled:opacity-40">
                <CheckCheck size={13} /> Mark all read
              </button>
            </header>
            <ul className="max-h-[calc(70dvh-52px)] overflow-y-auto p-2">
              {items === null && !failed && <li className="grid place-items-center p-8 text-white/65"><Loader2 className="animate-spin" size={18} /></li>}
              {failed && items === null && <li className="p-6 text-center text-sm text-white/70">Could not load notifications.</li>}
              {items?.length === 0 && <li className="p-8 text-center text-sm text-white/65">You&apos;re all caught up.</li>}
              {items?.map((n) => {
                const isNew = new Date(n.createdAt).getTime() > seen;
                const Icon = n.level === "info" ? Info : AlertTriangle;
                return (
                  <li key={n.id}>
                    <Link href={n.href} onClick={() => setOpen(false)} className={cn("flex gap-3 rounded-2xl p-3 transition hover:bg-white/5", isNew && "bg-gold-400/10")}>
                      <span className={cn("mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl", levelStyle[n.level])}><Icon size={15} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-start justify-between gap-2">
                          <b className="text-sm font-semibold leading-snug">{n.title}</b>
                          {isNew && <i className="mt-1.5 size-2 shrink-0 rounded-full bg-gold-500" aria-label="New" />}
                        </span>
                        <span className="mt-0.5 block text-xs text-white/70">{n.detail}</span>
                        <span className="mt-1 block text-[11px] text-white/60">{ago(n.createdAt)}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
