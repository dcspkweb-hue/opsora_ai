import type { Metadata } from "next";
import { brand } from "@/config/brand";
import { LandingPage } from "@/components/landing/LandingPage";

export const metadata: Metadata = {
  title: { absolute: `${brand.product} · ${brand.tagline}` },
  description: `${brand.tagline} ${brand.heroLine} Shifts, attendance, HR, training, communication and reviews with an AI copilot.`,
};

/** Public landing page. Signed-in users reach the app through "Get Started" or /dashboard. */
export default function Home() {
  return <LandingPage />;
}
