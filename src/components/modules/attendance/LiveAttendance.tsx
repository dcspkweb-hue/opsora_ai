"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

/** Fired on window when attendance visible to the user changes. */
export const ATTENDANCE_CHANGED_EVENT = "opsora:attendance-changed";

const POLL_MS = 5_000;

/**
 * Keeps attendance on screen live: every few seconds, while the tab is
 * visible, it asks the server whether anything changed (a biometric punch, a
 * web clock-in, an exception). When it did, it soft-refreshes the page (keeps
 * scroll and typed input; skipped while a dialog is open) and tells listeners
 * such as the Attendance table to reload. Renders nothing.
 */
export function LiveAttendance() {
  const router = useRouter();
  const version = useRef<string | null>(null);
  const busy = useRef(false);

  useEffect(() => {
    let stopped = false;

    const check = async () => {
      if (stopped || busy.current || document.visibilityState !== "visible") return;
      busy.current = true;
      try {
        const res = await fetch("/api/v1/attendance/live", { cache: "no-store" });
        if (!res.ok) return;
        const data: { version?: string } = await res.json();
        if (!data.version) return;
        const changed = version.current !== null && version.current !== data.version;
        version.current = data.version;
        if (changed) {
          window.dispatchEvent(new Event(ATTENDANCE_CHANGED_EVENT));
          if (!document.body.classList.contains("opsora-modal-open")) router.refresh();
        }
      } catch {
        // Offline or a blip: the next tick tries again.
      } finally {
        busy.current = false;
      }
    };

    void check();
    const timer = setInterval(() => void check(), POLL_MS);
    const onReturn = () => {
      if (document.visibilityState === "visible") void check();
    };
    window.addEventListener("focus", onReturn);
    document.addEventListener("visibilitychange", onReturn);

    return () => {
      stopped = true;
      clearInterval(timer);
      window.removeEventListener("focus", onReturn);
      document.removeEventListener("visibilitychange", onReturn);
    };
  }, [router]);

  return null;
}
