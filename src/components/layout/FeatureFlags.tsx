"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { FeatureFlags, FeatureKey } from "@/config/features";

type FeatureFlagsState = {
  /** null until loaded: treat everything as on so nothing flickers away by mistake. */
  features: FeatureFlags | null;
  canManage: boolean;
  isOn: (key: FeatureKey | null | undefined) => boolean;
  /** Settings → Features calls this after a change so the sidebar updates at once. */
  update: (features: FeatureFlags) => void;
};

const Ctx = createContext<FeatureFlagsState>({ features: null, canManage: false, isOn: () => true, update: () => {} });

export function FeatureFlagsProvider({ children }: { children: ReactNode }) {
  const [features, setFeatures] = useState<FeatureFlags | null>(null);
  const [canManage, setCanManage] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/v1/settings/features", { cache: "no-store", signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { features: FeatureFlags; canManage: boolean } | null) => {
        if (!data) return;
        setFeatures(data.features);
        setCanManage(data.canManage);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  const isOn = useCallback((key: FeatureKey | null | undefined) => !key || !features || features[key] !== false, [features]);

  return <Ctx.Provider value={{ features, canManage, isOn, update: setFeatures }}>{children}</Ctx.Provider>;
}

export const useFeatureFlags = () => useContext(Ctx);
