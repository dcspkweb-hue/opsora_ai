import type { Metadata } from "next";
import { LegalPage } from "@/components/landing/LegalPage";
import { brand } from "@/config/brand";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: `How ${brand.product} collects, uses and protects workforce and personal data.`,
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      intro={`${brand.company} ("DCS", "we", "us") provides ${brand.product}, a workforce management platform. This policy explains what personal data we handle, why, and the choices you have.`}
      sections={[
        { title: "Who is responsible", body: [`Your employer or organisation (the "Company") decides what employee data is entered into ${brand.product} and is the controller of that data. DCS acts as a processor on the Company's behalf, and as controller for account, security and billing data about the people who sign up.`] },
        { title: "Data we collect", body: [[
          "Account data: name, email address, hashed password, role and company membership.",
          "Workforce data entered by your Company: employee records, shifts, attendance, leave, documents, job descriptions, goals and reviews.",
          "Biometric device punches: employee IDs and punch timestamps sent from your attendance devices through the Opsora agent. We do not store fingerprint or face templates.",
          "Content you create: posts, comments, feedback, course progress and quiz results.",
          "Enquiry data: the name, email, phone, company and message you send through our contact form. We use it only to reply to you about a subscription.",
          "Technical data: IP address, browser type and security logs used for sign-in protection and audit trails.",
        ]] },
        { title: "How we use data", body: [[
          "To provide and secure the platform and its modules.",
          "To send service emails such as verification, password reset and invitations.",
          "To generate insights and Ora AI answers for your Company.",
          "To detect abuse, enforce rate limits and keep audit logs.",
          "To meet legal obligations.",
        ], "We do not sell personal data and we do not use your Company's data to advertise to you."] },
        { title: "Ora AI", body: [`Ora can answer questions using your Company's data. When an AI provider is enabled, only the information needed to answer the question is sent to it. It is not used to train models on your Company's data.`] },
        { title: "Service providers", body: ["We use trusted providers to run the service, such as database hosting, email delivery and file storage for course materials. They may process data only on our instructions and under confidentiality and security obligations."] },
        { title: "Retention", body: ["We keep data for as long as your Company's account is active. Your Company can ask us to delete or export its data. Security and audit logs are kept for a limited period and then removed, unless the law requires longer."] },
        { title: "Your rights", body: ["You may ask to access, correct or delete your personal data, or object to how it is used. Because your Company controls workforce data, we may direct some requests to your employer. Contact us at the address below."] },
        { title: "Security", body: ["We protect data with encryption in transit, hashed passwords, role-based access and tenant isolation. See our Security Policy for details."] },
        { title: "Changes and contact", body: [`We may update this policy and will change the date above when we do. Questions: ${brand.contact.email} or ${brand.contact.phone}.`] },
      ]}
    />
  );
}
