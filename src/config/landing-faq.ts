/**
 * Landing-page FAQ. Rendered visibly on "/" and reused for the FAQPage
 * JSON-LD, so the structured data always matches what visitors see.
 */
export const landingFaq: { q: string; a: string }[] = [
  {
    q: "What is Opsora AI?",
    a: "Opsora AI is a workforce platform for multi-branch businesses. It brings shifts and attendance, HR, analytics, training, internal communication and performance reviews into one system, with Ora, an AI copilot, watching every branch.",
  },
  {
    q: "Which attendance machines can it connect to?",
    a: "Fingerprint, card and face machines connect in three ways: a small local agent that reads machines on your network (for example ZKTeco models such as the K40), ADMS push for machines that send data to a server, and cloud connections. Web and mobile clock-ins land in the same attendance records.",
  },
  {
    q: "Is our fingerprint or face data stored?",
    a: "No. Opsora receives only the machine user number, the punch time and the verification type. Fingerprint and face templates stay on the machine.",
  },
  {
    q: "Can managers see every branch?",
    a: "Only if you allow it. Access is role-based: owners and admins see the whole company, managers see the branches assigned to them, and employees see their own records. Ora follows the same rules.",
  },
  {
    q: "How is Opsora priced?",
    a: "Pricing is per location and per user. Tell us your number of branches and staff through the contact form and we will send a quote.",
  },
  {
    q: "How long does set-up take?",
    a: "Most teams are running within days: create the workspace, add branches and people, then connect your attendance machines. We help you through set-up.",
  },
];
