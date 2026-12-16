import type { Metadata } from "next";
import { brand } from "@/config/brand";
import { LegalPage, type LegalSection } from "@/components/landing/LegalPage";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: `How ${brand.product} collects, uses and protects personal data.`,
  alternates: { canonical: "/privacy" },
};

const email = brand.contact.email;

const sections: LegalSection[] = [
  {
    id: "who-we-are",
    title: "Who we are",
    body: (
      <p>
        {brand.product} is a workforce management platform operated by <strong>{brand.company}</strong> (&quot;we&quot;, &quot;us&quot;). You can reach us at{" "}
        <a href={`mailto:${email}`}>{email}</a> or {brand.contact.phone}.
      </p>
    ),
  },
  {
    id: "our-role",
    title: "Our role",
    body: (
      <>
        <p>
          <strong>Customer workspaces.</strong> When a company uses {brand.product}, that company decides what employee data goes into its workspace and why. We process that
          data on the company&apos;s behalf and according to its instructions. If you are an employee, your employer is responsible for informing you and is your first point of
          contact for your data.
        </p>
        <p>
          <strong>Our website and contact form.</strong> For visitors and for people who contact us, we decide how the data is used, as described here.
        </p>
      </>
    ),
  },
  {
    id: "what-we-collect",
    title: "What we collect",
    body: (
      <>
        <p>
          <strong>Contact form:</strong> your name, work email, phone number, company name, industry, city, number of locations and users, and your message. To prevent abuse
          we keep a salted one-way hash of your IP address, never the address itself.
        </p>
        <p>
          <strong>Accounts:</strong> name, email address, password (stored only as a secure hash), role, company memberships and sign-in times.
        </p>
        <p>
          <strong>Workspace data entered by customers</strong>, which may include:
        </p>
        <ul>
          <li>employee profiles, job titles, branches, departments and documents;</li>
          <li>shifts, clock-in and clock-out times and lateness, and location coordinates if a company uses GPS clock-in;</li>
          <li>leave requests, training progress, goals, reviews, announcements and comments.</li>
        </ul>
        <p>
          <strong>Biometric attendance machines:</strong> we receive only the user number stored on the machine, the time of each punch and the verification type (for
          example fingerprint or card). Fingerprint and face templates stay on the machine; we do not receive or store them.
        </p>
        <p>
          <strong>Ora, the AI copilot:</strong> questions and answers are logged for the workspace. To answer, the workspace data that the user&apos;s role is allowed to see is
          sent to an AI model provider (see section 5).
        </p>
        <p>
          <strong>Security records:</strong> audit logs of sensitive changes and rate-limit counters, which use hashed identifiers.
        </p>
      </>
    ),
  },
  {
    id: "how-we-use",
    title: "How we use data",
    body: (
      <ul>
        <li>to provide, secure and support the service;</li>
        <li>to contact companies that asked us to, and to prepare a quote and set-up;</li>
        <li>to send service emails such as account verification and password resets;</li>
        <li>to detect and prevent fraud, abuse and security incidents.</li>
      </ul>
    ),
  },
  {
    id: "sharing",
    title: "Service providers and sharing",
    body: (
      <>
        <p>We do not sell personal data and we do not use it for advertising. We share it only with providers that help us run the service:</p>
        <ul>
          <li>hosting and database providers;</li>
          <li>an email delivery provider;</li>
          <li>a media storage provider for training videos and documents;</li>
          <li>AI model providers (accessed through OpenRouter or Anthropic) that generate Ora&apos;s answers.</li>
        </ul>
        <p>Some of these providers may process data outside Pakistan. We may also disclose data where the law requires it.</p>
      </>
    ),
  },
  {
    id: "security",
    title: "How we protect data",
    body: (
      <ul>
        <li>each company&apos;s data is kept separate, in the application and in the database itself;</li>
        <li>role-based access: managers see only their branches, employees only their own data;</li>
        <li>passwords and device keys are stored only as hashes, and connections use encryption (HTTPS);</li>
        <li>attendance machines must authenticate and uploads are signed;</li>
        <li>sensitive changes are recorded in an audit log.</li>
      </ul>
    ),
  },
  {
    id: "retention",
    title: "How long we keep data",
    body: (
      <>
        <p>Contact-form data is kept while we are in discussion with you and for a reasonable period afterwards, unless you ask us to delete it sooner.</p>
        <p>
          Workspace data is kept for as long as the customer&apos;s account is active, and is then deleted or returned as agreed with the customer. Backups are kept for a limited
          time for recovery.
        </p>
      </>
    ),
  },
  {
    id: "your-rights",
    title: "Your choices and rights",
    body: (
      <p>
        You can ask to access, correct or delete your personal data. If your data is in an employer&apos;s workspace, please contact your employer first; we will help them respond.
        For anything else, email <a href={`mailto:${email}`}>{email}</a>.
      </p>
    ),
  },
  {
    id: "children",
    title: "Children",
    body: <p>{brand.product} is a workplace service and is not intended for children.</p>,
  },
  {
    id: "changes",
    title: "Changes to this policy",
    body: <p>We may update this policy. The date at the top shows when it last changed; significant changes will be communicated to customers.</p>,
  },
];

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      intro={<p>This policy explains what personal data {brand.product} handles, why, and how it is protected.</p>}
      sections={sections}
    />
  );
}
