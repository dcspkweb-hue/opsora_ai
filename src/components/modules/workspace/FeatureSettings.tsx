"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { features, type FeatureFlags, type FeatureKey } from "@/config/features";
import { useFeatureFlags } from "@/components/layout/FeatureFlags";
import { useConfirm, useToast } from "@/components/ui/kit";
import { cn } from "@/lib/utils";

/** Settings → Features: owners and admins switch whole modules on or off for the company. */
export function FeatureSettings() {
  const { features: flags, update } = useFeatureFlags();
  const toast = useToast();
  const askConfirm = useConfirm();
  const [savingKey, setSavingKey] = useState<FeatureKey | null>(null);

  async function toggle(key: FeatureKey, label: string, enabled: boolean) {
    if (
      !enabled &&
      !(await askConfirm({
        title: `Turn off ${label}?`,
        message: "Everyone in this company loses access to it straight away. Its data is kept, and you can turn it back on at any time.",
        confirmLabel: "Turn off",
      }))
    ) {
      return;
    }

    setSavingKey(key);
    try {
      const res = await fetch("/api/v1/settings/features", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key, enabled }),
      });
      const data: { features?: FeatureFlags; error?: string } = await res.json().catch(() => ({}));
      if (!res.ok || !data.features) throw new Error(data.error || "Could not update the feature.");
      update(data.features);
      toast(`${label} turned ${enabled ? "on" : "off"}`, enabled ? "success" : "info");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not update the feature.", "error");
    } finally {
      setSavingKey(null);
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-white/70">
        Switch modules on or off for your whole company. A module that is off disappears from the menu for everyone, and its data stays safe.
      </p>
      <ul className="grid gap-3 md:grid-cols-2">
        {features.map((f) => {
          const on = flags ? flags[f.key] : true;
          const busy = savingKey === f.key;
          return (
            <li
              key={f.key}
              className={cn(
                "flex items-start gap-4 rounded-2xl border p-4 transition",
                on ? "border-emerald-500/40 bg-emerald-50/70" : "border-white/[0.1] bg-silk/60",
              )}
            >
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 font-semibold">
                  {f.label}
                  <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-bold", on ? "bg-emerald-600 text-[#fffdf9]" : "bg-navy-700/10 text-white/70")}>
                    {on ? "On" : "Off"}
                  </span>
                </p>
                <p className="mt-1 text-sm text-white/70">{f.description}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={on}
                aria-label={`${f.label}: ${on ? "on" : "off"}`}
                disabled={!flags || savingKey !== null}
                onClick={() => toggle(f.key, f.label, !on)}
                className={cn(
                  "relative mt-0.5 inline-flex h-7 w-12 shrink-0 items-center rounded-full transition disabled:cursor-wait disabled:opacity-60",
                  on ? "bg-emerald-600" : "bg-navy-700/25",
                )}
              >
                <span className={cn("grid size-5 place-items-center rounded-full bg-[#fffdf9] shadow transition-transform", on ? "translate-x-6" : "translate-x-1")}>
                  {busy && <Loader2 size={12} className="animate-spin text-navy-700" />}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
