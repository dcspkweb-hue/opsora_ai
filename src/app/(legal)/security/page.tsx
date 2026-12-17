import type { Metadata } from "next";
import { LegalPage } from "@/components/landing/LegalPage";
import { brand } from "@/config/brand";

export const metadata: Metadata = {
  title: "Security Policy",
  description: `How ${brand.product} protects your workforce data.`,
  alternates: { canonical: "/security" },
};

export default function SecurityPage() {
  return (
    <LegalPage
      title="Security Policy"
      intro={`Workforce data is sensitive. This page summarises how ${brand.product} is built to protect it.`}
      sections={[
        { title: "Access control", body: [[
          "Role-based access for owners, managers and employees.",
          "Every record is scoped to a company, so one organisation cannot see another's data.",
          "Invitation-based onboarding with expiring, single-use links.",
        ]] },
        { title: "Authentication", body: [[
          "Passwords are stored only as salted hashes.",
          "Sessions use signed tokens in httpOnly cookies.",
          "Email verification, password reset and rate limiting on sign-in attempts.",
        ]] },
        { title: "Data protection", body: [[
          "Encryption in transit between your browser, devices and our servers.",
          "Biometric integrations send only employee IDs and punch times, authenticated with per-agent credentials.",
          "Uploaded course materials are served through signed, access-checked links.",
        ]] },
        { title: "Monitoring and audit", body: ["Important actions in Settings, such as member and branch changes, are written to an audit log that company admins can review."] },
        { title: "Reporting a vulnerability", body: [`If you believe you have found a security issue, email ${brand.contact.email} with the details. Please give us reasonable time to fix it before disclosing it publicly. We will acknowledge your report and keep you updated.`] },
      ]}
    />
  );
}
