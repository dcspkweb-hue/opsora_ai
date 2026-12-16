import type { Metadata } from "next";
import { brand } from "@/config/brand";
import { LegalPage, type LegalSection } from "@/components/landing/LegalPage";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: `The terms that apply to using ${brand.product}.`,
  alternates: { canonical: "/terms" },
};

const email = brand.contact.email;

const sections: LegalSection[] = [
  {
    id: "agreement",
    title: "Agreement",
    body: (
      <p>
        These terms apply to {brand.product}, provided by <strong>{brand.company}</strong>. By creating an account or using the service you agree to them on behalf of yourself and,
        where applicable, your company. A signed order or agreement with us takes priority over these terms where they differ.
      </p>
    ),
  },
  {
    id: "service",
    title: "The service",
    body: (
      <p>
        {brand.product} provides tools for shifts and attendance, HR, analytics, training, internal communication, performance reviews, biometric attendance integration and an AI
        copilot. We improve the service over time and may change or remove features.
      </p>
    ),
  },
  {
    id: "accounts",
    title: "Accounts and security",
    body: (
      <ul>
        <li>keep your password and any device API keys confidential, and tell us promptly about any unauthorised use;</li>
        <li>account owners and admins are responsible for who they invite and which roles they assign;</li>
        <li>you are responsible for activity under your account.</li>
      </ul>
    ),
  },
  {
    id: "customer-responsibilities",
    title: "Your responsibilities",
    body: (
      <ul>
        <li>only enter data you are allowed to process, and keep it accurate;</li>
        <li>inform your employees about the data you keep and, where the law requires, get their consent, including for attendance machines and GPS clock-in;</li>
        <li>comply with the laws that apply to your business and your workforce.</li>
      </ul>
    ),
  },
  {
    id: "acceptable-use",
    title: "Acceptable use",
    body: (
      <>
        <p>You must not:</p>
        <ul>
          <li>try to access another company&apos;s data or bypass security or role restrictions;</li>
          <li>probe, scan or attack the service, or overload it, except in security testing we have agreed in writing;</li>
          <li>upload malware or unlawful content, or use the service to harass anyone;</li>
          <li>resell or copy the service without our permission.</li>
        </ul>
        <p>
          Found a security issue? Please report it to <a href={`mailto:${email}`}>{email}</a> and give us a reasonable time to fix it before disclosure.
        </p>
      </>
    ),
  },
  {
    id: "fees",
    title: "Subscriptions and fees",
    body: (
      <p>
        {brand.product} is priced per location and per user, as set out in your quote or order. Fees, billing periods and any trial are agreed with you in writing. We will give
        notice before changing prices for an existing subscription.
      </p>
    ),
  },
  {
    id: "your-data",
    title: "Your data",
    body: (
      <p>
        Your company owns the data it puts into its workspace. You allow us to host and process it only to provide and secure the service, as described in our{" "}
        <a href="/privacy">Privacy Policy</a>. At the end of your subscription your data is deleted or returned as agreed.
      </p>
    ),
  },
  {
    id: "ai",
    title: "AI features",
    body: (
      <p>
        Ora generates answers automatically and can be wrong or incomplete. Check important information, such as pay, attendance disputes or disciplinary matters, before acting on
        it. Actions Ora proposes run only after a user confirms them.
      </p>
    ),
  },
  {
    id: "availability",
    title: "Availability and support",
    body: (
      <p>
        We work to keep the service available and secure, but it may sometimes be interrupted for maintenance or by events outside our control. Any service levels we commit to
        are set out in your agreement.
      </p>
    ),
  },
  {
    id: "ip",
    title: "Intellectual property",
    body: <p>The service, its software, design and brand belong to {brand.company}. These terms do not transfer any of those rights to you.</p>,
  },
  {
    id: "termination",
    title: "Suspension and termination",
    body: (
      <p>
        You may stop using the service at any time, subject to your subscription terms. We may suspend access that threatens the security of the service or other customers, or
        that breaks these terms, and will tell you why where we can.
      </p>
    ),
  },
  {
    id: "liability",
    title: "Disclaimers and liability",
    body: (
      <p>
        Except as stated in your agreement, the service is provided &quot;as is&quot;. To the extent the law allows, we are not liable for indirect or consequential losses, and our
        total liability is limited to the fees you paid us in the 12 months before the claim.
      </p>
    ),
  },
  {
    id: "law",
    title: "Governing law",
    body: <p>These terms are governed by the laws of Pakistan, and disputes are subject to the courts of Pakistan.</p>,
  },
  {
    id: "contact",
    title: "Contact",
    body: (
      <p>
        Questions about these terms: <a href={`mailto:${email}`}>{email}</a> or {brand.contact.phone}.
      </p>
    ),
  },
];

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of Service"
      intro={<p>Please read these terms carefully. They explain what you can expect from us and what we expect from you.</p>}
      sections={sections}
    />
  );
}
