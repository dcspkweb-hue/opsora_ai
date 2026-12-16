import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { brand } from "@/config/brand";

export const alt = `${brand.product}: ${brand.tagline}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Read once at module scope (no request data involved).
const logo = `data:image/png;base64,${await readFile(join(process.cwd(), "public/brand/dcs-logo.png"), "base64")}`;

/** Social share card for the landing page (WhatsApp, LinkedIn, X, Facebook). */
export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          background: "radial-gradient(120% 90% at 20% 0%, #28245F 0%, #13112F 55%, #0B0A1F 100%)",
          color: "white",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logo} width={84} height={84} alt="" style={{ borderRadius: 999, background: "white", border: "4px solid #FBAE44" }} />
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: 40, fontWeight: 700 }}>
              {brand.shortName}&nbsp;<span style={{ color: "#FBAE44" }}>AI</span>
            </div>
            <div style={{ fontSize: 18, letterSpacing: 3, color: "rgba(255,255,255,0.6)" }}>BY DREAM CYBER SECURITY</div>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", flexWrap: "wrap", fontSize: 68, fontWeight: 800, lineHeight: 1.05, maxWidth: 980 }}>
            The AI operating system for your&nbsp;<span style={{ color: "#FBAE44" }}>workforce.</span>
          </div>
          <div style={{ marginTop: 22, fontSize: 30, color: "rgba(255,255,255,0.75)" }}>{brand.heroLine}</div>
        </div>

        <div style={{ display: "flex", gap: 14 }}>
          {["Shifts & attendance", "HR", "Biometric machines", "Ora AI copilot"].map((t) => (
            <div key={t} style={{ display: "flex", padding: "10px 22px", borderRadius: 999, background: "#FBAE44", color: "#13112F", fontSize: 22, fontWeight: 700 }}>
              {t}
            </div>
          ))}
        </div>
      </div>
    ),
    size,
  );
}
