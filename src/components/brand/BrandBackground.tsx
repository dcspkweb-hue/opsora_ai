import Image from "next/image";
import { brand } from "@/config/brand";

/**
 * The backdrop behind every glass panel (the "room" in the reference video):
 * deep navy, slow-moving gold/indigo light, and the DCS shield watermark.
 * Fixed and non-interactive, so pages simply render on top of it.
 */
export function BrandBackground() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-navy-950">
      {/* base gradient */}
      <div className="absolute inset-0 bg-[radial-gradient(120%_80%_at_50%_0%,#28245f_0%,#13112f_55%,#0b0a1f_100%)]" />
      {/* moving light */}
      <div className="absolute -left-[10%] -top-[20%] h-[70vmax] w-[70vmax] animate-float rounded-full bg-[radial-gradient(circle,rgba(251,174,68,0.22),transparent_60%)] blur-3xl" />
      <div className="absolute -bottom-[25%] -right-[15%] h-[65vmax] w-[65vmax] animate-float rounded-full bg-[radial-gradient(circle,rgba(111,104,180,0.35),transparent_60%)] blur-3xl [animation-delay:-7s]" />
      {/* DCS logo watermark, softened like an object seen through glass */}
      <div className="absolute left-1/2 top-1/2 h-[78vmin] w-[78vmin] -translate-x-1/2 -translate-y-1/2 opacity-[0.14] blur-[1px] saturate-[1.2]">
        <Image src={brand.logo} alt="" fill priority sizes="78vmin" className="object-contain" />
      </div>
      {/* subtle grid + vignette */}
      <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.03)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.03)_1px,transparent_1px)] bg-[size:64px_64px] [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_75%)]" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_40%,rgba(5,4,18,0.75)_100%)]" />
    </div>
  );
}
