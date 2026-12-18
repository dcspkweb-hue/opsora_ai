"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { FeatureFlags, FeatureKey } from "@/config/features";

export type AppRole = "OWNER" | "ADMIN" | "MANAGER" | "EMPLOYEE";
const rank: Record<AppRole, number> = { EMPLOYEE: 0, MANAGER: 1, ADMIN: 2, OWNER: 3 };

type AccessState = {
  /** null until loaded: features count as on, so nothing flickers away by mistake. */
  features: FeatureFlags | null;
  /** null until loaded: role-gated items stay hidden until we know the role. */
  role: AppRole | null;
  canManage: boolean;
  isOn: (key: FeatureKey | null | undefined) => boolean;
  /** True only once the role is known and is at least `minRole`. */
  hasRole: (minRole: AppRole) => boolean;
  /** Settings → Features calls this after a change so the menu updates at once. */
  update: (features: FeatureFlags) => void;
};

const Ctx = createContext<AccessState>({
  features: null,
  role: null,
  canManage: false,
  isOn: () => true,
  hasRole: () => false,
  update: () => {},
});

/** How often an open, visible tab pulls fresh data in the background. */
const REFRESH_MS = 60_000;
/** Coming back to the tab refreshes at once, but not more often than this. */
const MIN_GAP_MS = 15_000;

/**
 * Keeps the signed-in user's access (role + company features) and the page
 * data current without a manual reload:
 * - polls access every minute while the tab is visible, and when it regains focus;
 * - soft-refreshes the server-rendered page (`router.refresh()`), which keeps
 *   scroll, open tabs and typed input, and skips while a dialog is open;
 * - if the role or features changed, refreshes straight away so menus and
 *   pages match the new permissions.
 */
export function FeatureFlagsProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [features, setFeatures] = useState<FeatureFlags | null>(null);
  const [role, setRole] = useState<AppRole | null>(null);
  const [canManage, setCanManage] = useState(false);
  const known = useRef<string | null>(null);
  const lastSync = useRef(0);

  const sync = useCallback(
    async (refreshPage: boolean) => {
      lastSync.current = Date.now();
      try {
        const res = await fetch("/api/v1/settings/features", { cache: "no-store" });
        if (res.status === 401) {
          // Signed out elsewhere (or session revoked): let the server send them to login.
          router.refresh();
          return;
        }
        if (!res.ok) return;
        const data: { features: FeatureFlags; canManage: boolean; role: AppRole } = await res.json();
        const fingerprint = JSON.stringify([data.role, data.features]);
        const changed = known.current !== null && known.current !== fingerprint;
        known.current = fingerprint;
        setFeatures(data.features);
        setRole(data.role);
        setCanManage(data.canManage);
        const dialogOpen = document.body.classList.contains("opsora-modal-open");
        if (changed || (refreshPage && !dialogOpen)) router.refresh();
      } catch {
        // Offline or a blip: try again on the next tick.
      }
    },
    [router],
  );

  useEffect(() => {
    const first = setTimeout(() => void sync(false), 0);
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void sync(true);
    }, REFRESH_MS);
    const onReturn = () => {
      if (document.visibilityState === "visible" && Date.now() - lastSync.current > MIN_GAP_MS) void sync(true);
    };
    window.addEventListener("focus", onReturn);
    document.addEventListener("visibilitychange", onReturn);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      window.removeEventListener("focus", onReturn);
      document.removeEventListener("visibilitychange", onReturn);
    };
  }, [sync]);

  const isOn = useCallback((key: FeatureKey | null | undefined) => !key || !features || features[key] !== false, [features]);
  const hasRole = useCallback((minRole: AppRole) => role !== null && rank[role] >= rank[minRole], [role]);
  const update = useCallback((next: FeatureFlags) => {
    setFeatures(next);
    known.current = null; // our own change: don't treat the next poll as "changed elsewhere"
  }, []);

  return <Ctx.Provider value={{ features, role, canManage, isOn, hasRole, update }}>{children}</Ctx.Provider>;
}

export const useFeatureFlags = () => useContext(Ctx);
