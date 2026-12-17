import type { Metadata } from "next";
import { LegalPage } from "@/components/landing/LegalPage";
import { brand } from "@/config/brand";

export const metadata: Metadata = {
  title: "Cookie Policy",
  description: `The cookies ${brand.product} uses and why.`,
  alternates: { canonical: "/cookies" },
};

export default function CookiesPage() {
  return (
    <LegalPage
      title="Cookie Policy"
      intro={`${brand.product} uses a small number of cookies that are needed to keep you signed in and secure. We do not use advertising or cross-site tracking cookies.`}
      sections={[
        { title: "What we use", body: [[
          "Session cookie (opsora_session): an httpOnly, signed token that keeps you signed in. It is essential, so the service cannot work without it.",
          "Preference storage: your browser may remember small interface choices, such as whether you have seen the product tour.",
        ]] },
        { title: "What we don't use", body: ["No third-party advertising, retargeting or social tracking cookies are set by this site."] },
        { title: "Managing cookies", body: ["You can clear or block cookies in your browser settings. If you block the session cookie you will not be able to sign in."] },
        { title: "Contact", body: [`Questions about cookies: ${brand.contact.email}.`] },
      ]}
    />
  );
}
