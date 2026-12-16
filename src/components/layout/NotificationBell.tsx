"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, CalendarClock, CheckCheck, HeartHandshake, Megaphone, MessageSquare, Plane, ShieldCheck, Target, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type Item = {
  id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  readAt: string | null;
  createdAt: string;
};

type Page = { items: Item[]; unread: number; nextCursor: string | null };

const POLL_MS = 60_000;

function iconFor(type: string): LucideIcon {
  if (type.startsWith("leave.")) return Plane;
  if (type.startsWith("shift.")) return CalendarClock;
  if (type === "post.commented") return MessageSquare;
  if (type.startsWith("post.")) return Megaphone;
  if (type.startsWith("review.")) return HeartHandshake;
  if (type.startsWith("goal.")) return Target;
  if (type.startsWith("member.")) return ShieldCheck;
  return Bell;
}

function timeAgo(iso: string): string {
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d} d ago`;
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

/** Only follow internal app paths (the server already filters, this is belt and braces). */
const isInternal = (link: string | null): link is string => !!link && link.startsWith("/") && !link.startsWith("//") && !link.startsWith("/\\");

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { cache: "no-store", ...init, headers: { "Content-Type": "application/json", ...init?.headers } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json() as Promise<T>;
}

/** Top-bar bell: unread count, dropdown list, mark as read, refresh every minute. */
export function NotificationBell() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Item[]>([]);
  const [unread, setUnread] = useState(0);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);

  const refresh = useCallback(async () => {
    try {
      const page = await api<Page>("/api/v1/notifications?limit=20");
      setItems(page.items);
      setUnread(page.unread);
      setCursor(page.nextCursor);
      setError(false);
    } catch {
      setError(true);
    }
  }, []);

  // First load, then poll while the tab is visible, and refresh when it regains focus.
  useEffect(() => {
    const first = window.setTimeout(refresh, 0);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, POLL_MS);
    const onFocus = () => void refresh();
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [refresh]);

  // Close on outside click or Escape.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const toggle = () => {
    setOpen((v) => !v);
    if (!open) void refresh();
  };

  const markRead = async (body: { ids: string[] } | { all: true }) => {
    const now = new Date().toISOString();
    setItems((list) => list.map((n) => ("all" in body || body.ids.includes(n.id) ? { ...n, readAt: n.readAt ?? now } : n)));
    try {
      const res = await api<{ unread: number }>("/api/v1/notifications/read", { method: "POST", body: JSON.stringify(body) });
      setUnread(res.unread);
    } catch {
      void refresh();
    }
  };

  const openItem = (n: Item) => {
    if (!n.readAt) {
      setUnread((u) => Math.max(0, u - 1));
      void markRead({ ids: [n.id] });
    }
    setOpen(false);
    if (isInternal(n.link)) router.push(n.link);
  };

  const loadMore = async () => {
    if (!cursor) return;
    setLoading(true);
    try {
      const page = await api<Page>(`/api/v1/notifications?limit=20&cursor=${encodeURIComponent(cursor)}`);
      setItems((list) => [...list, ...page.items.filter((p) => !list.some((n) => n.id === p.id))]);
      setCursor(page.nextCursor);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  const badge = unread > 99 ? "99+" : String(unread);

  return (
    <div ref={wrap} className="relative">
      <button
        onClick={toggle}
        className="glass-strong relative grid size-11 place-items-center rounded-full"
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        <Bell size={17} />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-gold-400 px-1 text-[10px] font-bold text-navy-900 ring-2 ring-navy-900">
            {badge}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="glass absolute right-0 top-[calc(100%+0.6rem)] z-50 w-[min(24rem,calc(100vw-1.5rem))] animate-reveal overflow-hidden rounded-3xl"
        >
          <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
            <div>
              <p className="font-display text-sm font-semibold">Notifications</p>
              <p className="text-[11px] text-white/50">{unread ? `${unread} unread` : "You are all caught up"}</p>
            </div>
            {unread > 0 && (
              <button onClick={() => void markRead({ all: true })} className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs text-gold-300 transition hover:bg-white/10">
                <CheckCheck size={14} /> Mark all read
              </button>
            )}
          </div>

          <ul className="max-h-[26rem] overflow-y-auto p-2">
            {items.length === 0 && (
              <li className="px-4 py-10 text-center text-sm text-white/50">
                {error ? "Notifications could not be loaded. Try again in a moment." : "No notifications yet. Updates about your shifts, leave and team will show up here."}
              </li>
            )}
            {items.map((n) => {
              const I = iconFor(n.type);
              const unreadItem = !n.readAt;
              return (
                <li key={n.id}>
                  <button
                    onClick={() => openItem(n)}
                    className={cn("flex w-full gap-3 rounded-2xl px-3 py-3 text-left transition hover:bg-white/10", unreadItem && "bg-white/[0.05]")}
                  >
                    <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl", unreadItem ? "bg-gold-400/15 text-gold-300" : "bg-white/5 text-white/50")}>
                      <I size={16} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={cn("block text-sm leading-snug", unreadItem ? "font-semibold text-white" : "text-white/75")}>{n.title}</span>
                      {n.body && <span className="mt-0.5 block truncate text-xs text-white/55">{n.body}</span>}
                      <span className="mt-1 block text-[11px] text-white/40">{timeAgo(n.createdAt)}</span>
                    </span>
                    {unreadItem && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-gold-400" aria-label="Unread" />}
                  </button>
                </li>
              );
            })}
            {cursor && (
              <li className="p-1">
                <button onClick={() => void loadMore()} disabled={loading} className="w-full rounded-2xl py-2.5 text-xs text-white/60 transition hover:bg-white/10 disabled:opacity-50">
                  {loading ? "Loading…" : "Show older"}
                </button>
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
