"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Clock3, Loader2, LogOut, MessageCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/ui/kit";
import { ATTENDANCE_CHANGED_EVENT } from "@/components/modules/attendance/LiveAttendance";
import { useFeatureFlags } from "./FeatureFlags";

type Me = { linked: boolean; open: { clockIn: string; source: string } | null };

/** Clock in / out from anywhere. Hidden for accounts without an employee profile. */
export function ClockButton() {
  const router = useRouter();
  const toast = useToast();
  const { isOn } = useFeatureFlags();
  const [me, setMe] = useState<Me | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/attendance/me", { cache: "no-store" });
      if (res.ok) setMe((await res.json()) as Me);
    } catch {
      /* offline: keep what we have */
    }
  }, []);
  useEffect(() => {
    // Fetch on mount, then follow live attendance (a biometric punch updates it too).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    const again = () => void load();
    const tick = setInterval(() => document.visibilityState === "visible" && load(), 60_000);
    window.addEventListener(ATTENDANCE_CHANGED_EVENT, again);
    window.addEventListener("focus", again);
    return () => {
      clearInterval(tick);
      window.removeEventListener(ATTENDANCE_CHANGED_EVENT, again);
      window.removeEventListener("focus", again);
    };
  }, [load]);

  if (!me?.linked || !isOn("shifts")) return null;
  const clockedIn = !!me.open;
  const since = me.open ? new Date(me.open.clockIn).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : "";

  async function act() {
    if (busy) return;
    setBusy(true);
    const action = clockedIn ? "clock-out" : "clock-in";
    try {
      const res = await fetch(`/api/v1/attendance/${action}`, { method: "POST" });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) throw new Error(data?.error || `Could not ${clockedIn ? "clock out" : "clock in"}.`);
      toast(clockedIn ? "You are clocked out." : "You are clocked in.", "success");
      await load();
      window.dispatchEvent(new Event(ATTENDANCE_CHANGED_EVENT));
      router.refresh();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Something went wrong.", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={act}
      disabled={busy}
      title={clockedIn ? `Clocked in since ${since}${me.open?.source === "biometric" ? " (biometric)" : ""}. Click to clock out.` : "Clock in now"}
      className={cn(
        "inline-flex h-11 items-center gap-2 rounded-full px-3 text-sm font-semibold transition active:scale-[0.97] disabled:opacity-60 sm:px-4",
        clockedIn ? "border border-emerald-500/50 bg-emerald-50 text-emerald-800 hover:bg-emerald-100" : "glass-strong text-white hover:border-gold-500/70 hover:bg-gold-50",
      )}
    >
      {busy ? <Loader2 size={16} className="animate-spin" /> : clockedIn ? <LogOut size={16} /> : <Clock3 size={16} />}
      <span className="hidden md:inline">{clockedIn ? `Clock out · ${since}` : "Clock in"}</span>
      {clockedIn && <span className="size-2 animate-pulse rounded-full bg-emerald-500 md:hidden" />}
    </button>
  );
}

/** Shortcut to the WhatsApp AI integration, for owners, admins and managers. */
export function WhatsAppButton() {
  const { hasRole, isOn } = useFeatureFlags();
  if (!hasRole("MANAGER") || !isOn("whatsapp")) return null;
  return (
    <Link
      href="/settings?tab=integrations&whatsapp=connection"
      title="WhatsApp AI"
      className="inline-flex h-11 items-center gap-2 rounded-full border border-emerald-500/40 bg-emerald-50 px-3 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-100 active:scale-[0.97] sm:px-4"
    >
      <MessageCircle size={16} className="text-emerald-600" />
      <span className="hidden lg:inline">WhatsApp</span>
    </Link>
  );
}
