import Link from "next/link";
import { PowerOff } from "lucide-react";
import { features, type FeatureKey } from "@/config/features";

/** Shown instead of a module page when an owner/admin has switched that module off. */
export function FeatureOff({ feature, canManage }: { feature: FeatureKey; canManage: boolean }) {
  const label = features.find((f) => f.key === feature)?.label ?? "This module";
  return (
    <div className="glass mx-auto mt-10 max-w-lg rounded-[var(--radius-glass)] p-8 text-center animate-reveal">
      <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-navy-700 text-gold-300">
        <PowerOff size={24} />
      </span>
      <h1 className="mt-5 font-display text-xl font-bold">{label} is turned off</h1>
      <p className="mt-2 text-sm text-white/70">
        {canManage
          ? "Your company has switched this module off. You can turn it back on from Settings → Features."
          : "Your company has switched this module off. Ask an owner or admin if you need it."}
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Link href="/dashboard" className="rounded-full border border-navy-700/20 bg-silk px-5 py-2 text-sm font-semibold text-white/85 transition hover:border-navy-700/40">
          Back to dashboard
        </Link>
        {canManage && (
          <Link href="/settings?tab=features" className="rounded-full bg-navy-700 px-5 py-2 text-sm font-bold text-silk transition hover:bg-navy-600">
            Open Features
          </Link>
        )}
      </div>
    </div>
  );
}
