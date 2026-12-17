import type { Metadata } from "next";
import { LegalPage } from "@/components/landing/LegalPage";
import { brand } from "@/config/brand";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: `The terms that govern use of ${brand.product}.`,
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of Service"
      intro={`These terms govern your use of ${brand.product}, provided by ${brand.company}. By creating an account or using the service you agree to them.`}
      sections={[
        { title: "The service", body: [`${brand.product} is a workforce platform with modules for scheduling and attendance, HR, analytics, training, communication and feedback, plus the Ora AI copilot. Features may change as we improve the product.`] },
        { title: "Accounts", body: [[
          "You must provide accurate information and keep your credentials secret.",
          "You are responsible for activity under your account.",
          "Company owners and admins decide who is invited and what role they have.",
        ]] },
        { title: "Acceptable use", body: ["You agree not to:", [
          "break the law or infringe anyone's rights;",
          "upload malware or attempt to access data that is not yours;",
          "probe, overload or disrupt the service;",
          "resell or reverse engineer the service except where the law allows.",
        ]] },
        { title: "Your data", body: ["Your Company owns the data it puts into the service. You give us the right to host and process it only to provide the service. You are responsible for having a lawful basis to collect employee data, including attendance and biometric punch data, and for informing your staff."] },
        { title: "AI output", body: ["Ora's answers and suggestions are generated automatically and may be wrong. Review them before acting, especially for decisions about people such as pay, discipline or hiring."] },
        { title: "Availability and changes", body: ["We work to keep the service available but do not guarantee uninterrupted access. We may suspend accounts that breach these terms or put the service at risk."] },
        { title: "Liability", body: ["To the extent the law allows, the service is provided \"as is\" and DCS is not liable for indirect or consequential loss. Our total liability is limited to the fees paid in the 12 months before the claim."] },
        { title: "Termination", body: ["You can stop using the service at any time. On termination we will make your Company's data available for export for a reasonable period and then delete it, subject to the Privacy Policy."] },
        { title: "Governing law and contact", body: [`These terms are governed by the laws of Pakistan. Questions: ${brand.contact.email}.`] },
      ]}
    />
  );
}
