import Image from "next/image";
import { brand } from "@/config/brand";
import { cn } from "@/lib/utils";

/** Opsora AI wordmark with the DCS shield ("by DCS" endorsement). */
export function Logo({ compact = false, light = false, className }: { compact?: boolean; light?: boolean; className?: string }) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <span className="relative grid size-10 shrink-0 place-items-center rounded-full bg-silk p-0.5 shadow-[0_0_0_2px_rgba(251,174,68,0.7),0_8px_24px_-6px_rgba(251,174,68,0.45)]">
        <Image src={brand.logo} alt="Dream Cyber Security" width={40} height={40} className="rounded-full" priority />
      </span>
      {!compact && (
        <span className="leading-none">
          <span className="block font-display text-lg font-bold tracking-tight">
            {brand.shortName} <span className="text-gradient-gold">AI</span>
          </span>
          <span className={cn("mt-1 block whitespace-nowrap text-[9.5px] font-medium uppercase tracking-[0.12em]", light ? "text-silk/60" : "text-white/65")}>by Dream Cyber Security</span>
        </span>
      )}
    </div>
  );
}
