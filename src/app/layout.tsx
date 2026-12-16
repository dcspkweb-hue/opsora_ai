import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "@fontsource/poppins/600.css";
import "@fontsource/poppins/700.css";
import "./globals.css";
import { brand } from "@/config/brand";
import { BrandBackground } from "@/components/brand/BrandBackground";
import { siteUrl } from "@/config/seo";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: `${brand.product} · by DCS`, template: `%s · ${brand.product}` },
  description: `${brand.tagline} ${brand.heroLine}`,
  applicationName: brand.product,
  authors: [{ name: brand.company }],
};

export const viewport: Viewport = { themeColor: brand.colors.navyDeep };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="min-h-dvh">
        <BrandBackground />
        {children}
      </body>
    </html>
  );
}
