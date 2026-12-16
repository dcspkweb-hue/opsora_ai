import type { Metadata } from "next";
import { brand } from "@/config/brand";
import { LegalPage, type LegalSection } from "@/components/landing/LegalPage";

export const metadata: Metadata = {
  title: "Cookie Policy",
  description: `The cookies and browser storage ${brand.product} uses.`,
  alternates: { canonical: "/cookies" },
};

const sections: LegalSection[] = [
  {
    id: "summary",
    title: "In short",
    body: (
      <p>
        {brand.product} uses <strong>no advertising or analytics cookies</strong> and no third-party tracking. It uses one essential cookie to keep you signed in and one small
        setting stored in your browser.
      </p>
    ),
  },
  {
    id: "what-we-use",
    title: "What we use",
    body: (
      <div className="overflow-x-auto">
        <table className="w-full min-w-[32rem] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b-2 border-gold-300 text-navy-800">
              <th className="py-2 pr-4 font-semibold">Name</th>
              <th className="py-2 pr-4 font-semibold">Type</th>
              <th className="py-2 pr-4 font-semibold">Purpose</th>
              <th className="py-2 font-semibold">Lasts</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-navy-900/10 align-top">
              <td className="py-3 pr-4 font-mono text-xs">opsora_session</td>
              <td className="py-3 pr-4">Essential cookie</td>
              <td className="py-3 pr-4">Keeps you signed in. Not readable by page scripts (HttpOnly), sent only to Opsora, and sent only over HTTPS in production.</td>
              <td className="py-3">7 days, or until you sign out</td>
            </tr>
            <tr className="align-top">
              <td className="py-3 pr-4 font-mono text-xs">opsora_tour_seen</td>
              <td className="py-3 pr-4">Browser storage</td>
              <td className="py-3 pr-4">Remembers that you have seen the in-app product tour, so it is not shown again.</td>
              <td className="py-3">Until you clear it</td>
            </tr>
          </tbody>
        </table>
      </div>
    ),
  },
  {
    id: "public-site",
    title: "The public website",
    body: <p>Browsing our landing and policy pages sets no cookies. The contact form does not set cookies either.</p>,
  },
  {
    id: "control",
    title: "Your control",
    body: (
      <p>
        Because the session cookie is essential for signing in, there is no option to turn it off inside {brand.product}. You can delete cookies and browser storage in your
        browser settings at any time; you will then need to sign in again. If we ever add optional cookies, we will ask for your consent first and update this page.
      </p>
    ),
  },
  {
    id: "contact",
    title: "Contact",
    body: (
      <p>
        Questions: <a href={`mailto:${brand.contact.email}`}>{brand.contact.email}</a>. See also our <a href="/privacy">Privacy Policy</a>.
      </p>
    ),
  },
];

export default function CookiesPage() {
  return <LegalPage title="Cookie Policy" intro={<p>This page lists every cookie and browser setting {brand.product} uses, and why.</p>} sections={sections} />;
}
