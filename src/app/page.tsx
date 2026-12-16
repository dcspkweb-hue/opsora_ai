import type { Metadata } from "next";
import { LandingPage } from "@/components/landing/LandingPage";
import { brand } from "@/config/brand";
import { landingFaq } from "@/config/landing-faq";
import { siteUrl } from "@/config/seo";

const description = `${brand.tagline} ${brand.heroLine} Shifts, attendance, HR, training, communication and reviews with an AI copilot.`;

export const metadata: Metadata = {
  title: { absolute: `${brand.product} · ${brand.tagline}` },
  description,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: "/",
    siteName: brand.product,
    title: `${brand.product} · ${brand.tagline}`,
    description,
    locale: "en_PK",
  },
  twitter: {
    card: "summary_large_image",
    title: `${brand.product} · ${brand.tagline}`,
    description,
  },
};

/** Structured data for the landing page only. Facts here must match the visible page. */
function structuredData() {
  const url = siteUrl();
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${url}/#organization`,
        name: brand.company,
        alternateName: brand.companyShort,
        url,
        logo: `${url}${brand.logo}`,
        contactPoint: {
          "@type": "ContactPoint",
          contactType: "sales",
          email: brand.contact.email,
          telephone: brand.contact.phone,
          areaServed: "PK",
          availableLanguage: ["English", "Urdu"],
        },
      },
      {
        "@type": "WebSite",
        "@id": `${url}/#website`,
        url,
        name: brand.product,
        publisher: { "@id": `${url}/#organization` },
        inLanguage: "en",
      },
      {
        "@type": "SoftwareApplication",
        name: brand.product,
        applicationCategory: "BusinessApplication",
        applicationSubCategory: "Workforce management",
        operatingSystem: "Web",
        url,
        description,
        publisher: { "@id": `${url}/#organization` },
        featureList: [
          "Shift scheduling and attendance",
          "Biometric attendance machine integration (Agent, ADMS, Cloud)",
          "HR and employee records",
          "Workforce analytics",
          "Training academy",
          "Internal communication",
          "Performance reviews",
          "Ora AI operations copilot",
        ],
      },
      {
        "@type": "FAQPage",
        mainEntity: landingFaq.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
  };
}

/** Public landing page. Signed-in users reach the app through "Get Started" or /dashboard. */
export default function Home() {
  // "<" is escaped so the JSON can never close the script tag.
  const json = JSON.stringify(structuredData()).replace(/</g, "\\u003c");
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />
      <LandingPage />
    </>
  );
}
