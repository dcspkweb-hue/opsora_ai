export type ReviewType = "Manager" | "Peer" | "Self" | "Recognition";
export type FeedbackItem = { id: string; to: string; toRole: string; from: string; when: string; type: ReviewType; rating: number; good: string; better?: string };
export type TeamRating = { name: string; role: string; avg: number; reviews: number; trend: number };
export type GoalItem = { id: string; title: string; progress: number; due: string };

/** Demo feedback data. TODO(phase 1): load from `listReviews()` + goals table. */
export const feedbackDemo: FeedbackItem[] = [
  { id: "f1", to: "Usman Tariq", toRole: "Cashier", from: "Sana Malik", when: "2 days ago", type: "Manager", rating: 5, good: "Always on time, great on the till.", better: "Upsell desserts more often." },
  { id: "f2", to: "Ayesha Mirza", toRole: "Waiter", from: "Hamza Javed", when: "3 days ago", type: "Peer", rating: 4, good: "Calm with difficult guests.", better: "Tell the team earlier when running late." },
  { id: "f3", to: "Bilal Aslam", toRole: "Rider", from: "Sana Malik", when: "last week", type: "Recognition", rating: 5, good: "Covered two extra deliveries in the rain. Well done!" },
  { id: "f4", to: "Hamza Javed", toRole: "Line Cook", from: "Rabia Ahmed", when: "last week", type: "Manager", rating: 4, good: "Kitchen is always spotless.", better: "Follow the plating guide more closely." },
];

export const teamRatingsDemo: TeamRating[] = [
  { name: "Usman Tariq", role: "Cashier", avg: 4.8, reviews: 4, trend: 0.3 },
  { name: "Maryam Javed", role: "Waiter", avg: 4.7, reviews: 3, trend: 0.1 },
  { name: "Bilal Aslam", role: "Rider", avg: 4.6, reviews: 5, trend: 0.4 },
  { name: "Omar Khan", role: "Chef", avg: 4.5, reviews: 2, trend: -0.1 },
  { name: "Hamza Javed", role: "Line Cook", avg: 4.4, reviews: 4, trend: 0 },
  { name: "Ayesha Mirza", role: "Waiter", avg: 4.1, reviews: 3, trend: -0.2 },
];

export const goalsDemo: GoalItem[] = [
  { id: "g1", title: "Zero till discrepancies this month", progress: 60, due: "31 Dec" },
  { id: "g2", title: "Finish Customer Service course", progress: 30, due: "15 Dec" },
  { id: "g3", title: "Train 2 new cashiers", progress: 50, due: "20 Jan" },
];

export const sentimentDemo = [68, 71, 74, 73, 75, 72, 70, 72];
