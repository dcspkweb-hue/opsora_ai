export type FeedPost = {
  id: string;
  title: string;
  body: string;
  author: string;
  authorRole: string;
  when: string;
  audience: string;
  pinned?: boolean;
  mustAck?: boolean;
  reads: number;
  total: number;
  readByMe: boolean;
  comments: { id: string; author: string; text: string }[];
};
export type Channel = { id: string; name: string; members: number; unread: number };

/** Demo feed. TODO(phase 1): load from `listPosts()` in service.ts. */
export const postsDemo: FeedPost[] = [
  {
    id: "p1",
    title: "New hygiene SOP from Monday",
    body: "From Monday every kitchen team member must complete the Food Safety course and wear hair nets on every shift. Please acknowledge this post.",
    author: "Ahmed Raza",
    authorRole: "Owner / CEO",
    when: "03 Dec",
    audience: "All branches",
    pinned: true,
    mustAck: true,
    reads: 14,
    total: 24,
    readByMe: false,
    comments: [{ id: "c1", author: "Hamza Javed", text: "Noted. Hair nets have been restocked at Johar Town." }],
  },
  {
    id: "p2",
    title: "Bahria Town: AC maintenance on Thursday",
    body: "Technicians will be on site from 9 to 11 AM. The dining hall opens at 11:30.",
    author: "Sana Malik",
    authorRole: "Operations Manager",
    when: "Today",
    audience: "Bahria Town",
    reads: 6,
    total: 8,
    readByMe: true,
    comments: [],
  },
  {
    id: "p3",
    title: "December roster is published",
    body: "Check your shifts in Opsora Shifts. Swap requests close every Thursday at 6 PM.",
    author: "Sana Malik",
    authorRole: "Operations Manager",
    when: "01 Dec",
    audience: "All branches",
    reads: 21,
    total: 24,
    readByMe: true,
    comments: [],
  },
];

export const channelsDemo: Channel[] = [
  { id: "ch1", name: "company-news", members: 386, unread: 1 },
  { id: "ch2", name: "gulberg-team", members: 42, unread: 3 },
  { id: "ch3", name: "kitchen-leads", members: 18, unread: 0 },
  { id: "ch4", name: "riders", members: 37, unread: 5 },
  { id: "ch5", name: "managers", members: 16, unread: 0 },
];

export const engagementDemo = [
  { label: "Gulberg", value: 92 },
  { label: "DHA", value: 86 },
  { label: "Johar", value: 74 },
  { label: "Bahria", value: 61 },
  { label: "Model", value: 88 },
];
