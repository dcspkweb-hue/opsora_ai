import Image from "next/image";
import { brand } from "@/config/brand";

/**
 * The backdrop behind every glass panel: silk white with a soft gold glow, a quiet royal-blue
 * wash and the DCS shield as a faint watermark. Fixed and non-interactive.
 */
export function BrandBackground() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-silk-100">
      {/* silk base: warm white with a gentle diagonal sheen */}
      <div className="absolute inset-0 bg-[linear-gradient(120deg,#f1f3ff_0%,#fbf8f1_48%,#fff2dc_100%)]" />
      <div className="absolute inset-0 bg-[linear-gradient(115deg,transparent_30%,rgba(255,255,255,0.75)_46%,transparent_62%)]" />
      {/* moving light: gold and blue */}
      <div className="absolute -left-[12%] -top-[22%] h-[70vmax] w-[70vmax] animate-float rounded-full bg-[radial-gradient(circle,rgba(251,174,68,0.3),transparent_62%)] blur-3xl" />
      <div className="absolute -bottom-[28%] -right-[16%] h-[65vmax] w-[65vmax] animate-float rounded-full bg-[radial-gradient(circle,rgba(74,67,145,0.24),transparent_62%)] blur-3xl [animation-delay:-7s]" />
      {/* DCS watermark */}
      <div className="absolute left-1/2 top-1/2 h-[78vmin] w-[78vmin] -translate-x-1/2 -translate-y-1/2 opacity-[0.06] saturate-[1.2]">
        <Image src={brand.logo} alt="" fill priority sizes="78vmin" className="object-contain" />
      </div>
      {/* fine grid */}
      <div className="absolute inset-0 bg-[linear-gradient(rgba(40,36,95,0.035)_1px,transparent_1px),linear-gradient(90deg,rgba(40,36,95,0.035)_1px,transparent_1px)] bg-[size:64px_64px] [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_75%)]" />
    </div>
  );
}
