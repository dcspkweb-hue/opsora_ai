import { brand, modules } from "@/config/brand";
import { siteUrl } from "@/config/seo";

/**
 * /llms.txt — a plain summary of the public site for AI assistants and answer engines
 * (llmstxt.org format). Describes the landing page only; nothing behind sign-in.
 */
export function GET() {
  const base = siteUrl();
  const moduleLines = Object.values(modules).map((m) => `- ${m.name}: ${m.label}`);

  const body = [
    `# ${brand.product}`,
    "",
    `> ${brand.tagline} ${brand.heroLine} ${brand.product} is a multi-branch workforce platform by ${brand.company} for shifts, attendance, HR, training, internal communication and performance reviews, with an AI operations copilot called ${brand.assistant}.`,
    "",
    "Built for multi-branch businesses in Pakistan (PKR, Asia/Karachi), with role-based access for owners, admins, managers and employees.",
    "",
    "## Product",
    "",
    ...moduleLines,
    `- ${brand.assistant}: AI copilot that answers operations questions from live workspace data, limited to what each user's role may see`,
    "- Biometric attendance: fingerprint, card and face machines connect through a local Bridge Agent (LAN, e.g. ZKTeco K40), ADMS device push, or a vendor cloud connector",
    "",
    "## Security",
    "",
    "- Each company's data is isolated in the application and enforced in the database",
    "- Role-based access (Owner, Admin, Manager, Employee); managers see only their branches",
    "- Attendance devices authenticate and every upload is signed; full audit trail of sensitive changes",
    "",
    "## Pricing",
    "",
    "- Priced per location and per user. Request a quote through the contact form.",
    "",
    "## Links",
    "",
    `- [Home](${base}/): product overview, modules, biometric attendance, ${brand.assistant}, security and FAQ`,
    `- [Request a call back](${base}/#contact): contact form for companies that want ${brand.product}`,
    `- [Privacy Policy](${base}/privacy)`,
    `- [Terms of Service](${base}/terms)`,
    `- [Cookie Policy](${base}/cookies)`,
    "",
    "## Contact",
    "",
    `- Email: ${brand.contact.email}`,
    `- Phone: ${brand.contact.phone}`,
    "",
  ].join("\n");

  return new Response(body, { headers: { "content-type": "text/plain; charset=utf-8" } });
}
