import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "@fontsource/poppins/600.css";
import "@fontsource/poppins/700.css";
import "./globals.css";
import { brand } from "@/config/brand";
import { siteUrl } from "@/config/site";
import { BrandBackground } from "@/components/brand/BrandBackground";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: `${brand.product} · by DCS`, template: `%s · ${brand.product}` },
  description: `${brand.tagline} ${brand.heroLine}`,
  applicationName: brand.product,
  authors: [{ name: brand.company }],
  openGraph: { siteName: brand.product, type: "website", images: [{ url: brand.logo }] },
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
