export type Lesson = { id: string; title: string; minutes: number; body: string };
export type Question = { id: string; text: string; options: string[]; correct: number };
export type CourseCard = {
  id: string;
  title: string;
  category: "Compliance" | "Skills" | "Onboarding" | "Safety";
  description: string;
  due?: string;
  enrolled: number;
  completed: number;
  myProgress: number;
  passScore: number;
  lessons: Lesson[];
  quiz: Question[];
};

/** Demo course catalogue. TODO(phase 1): load from `listCourses()` + lessons/questions tables. */
export const coursesDemo: CourseCard[] = [
  {
    id: "food-safety",
    title: "Food Safety & Hygiene Basics",
    category: "Compliance",
    description: "Mandatory for all kitchen and front-of-house staff.",
    due: "15 Dec",
    enrolled: 22,
    completed: 12,
    myProgress: 33,
    passScore: 70,
    lessons: [
      { id: "l1", title: "Personal hygiene", minutes: 4, body: "Wash hands for 20 seconds before handling food, after using the washroom and after touching raw meat. Keep nails short and wear a clean uniform and hair net on every shift." },
      { id: "l2", title: "Safe temperatures", minutes: 5, body: "Keep cold food at 5°C or below and hot food at 63°C or above. Food left between these temperatures for more than 2 hours must be thrown away." },
      { id: "l3", title: "Cross-contamination", minutes: 4, body: "Use red boards for raw meat, green for vegetables and blue for fish. Store raw meat on the bottom shelf of the fridge." },
    ],
    quiz: [
      { id: "q1", text: "How long should you wash your hands?", options: ["5 seconds", "20 seconds", "1 minute"], correct: 1 },
      { id: "q2", text: "Cold food must be stored at or below…", options: ["5°C", "15°C", "25°C"], correct: 0 },
      { id: "q3", text: "Where should raw meat be kept in the fridge?", options: ["Top shelf", "Middle shelf", "Bottom shelf"], correct: 2 },
    ],
  },
  {
    id: "customer-service",
    title: "Customer Service Excellence",
    category: "Skills",
    description: "Greeting guests, handling complaints and upselling.",
    enrolled: 11,
    completed: 5,
    myProgress: 0,
    passScore: 70,
    lessons: [
      { id: "l1", title: "The first 30 seconds", minutes: 3, body: "Greet every guest within 30 seconds, make eye contact and smile. Use the guest's name when you know it." },
      { id: "l2", title: "Handling complaints", minutes: 5, body: "Listen fully, apologise, fix the issue quickly and inform your supervisor. Never argue with a guest." },
    ],
    quiz: [
      { id: "q1", text: "Greet a guest within…", options: ["30 seconds", "2 minutes", "5 minutes"], correct: 0 },
      { id: "q2", text: "When a guest complains you should first…", options: ["Explain the policy", "Listen fully", "Call security"], correct: 1 },
    ],
  },
  {
    id: "fire-safety",
    title: "Fire Safety & Emergency Exits",
    category: "Safety",
    description: "Annual refresher for every employee.",
    due: "31 Dec",
    enrolled: 24,
    completed: 19,
    myProgress: 100,
    passScore: 100,
    lessons: [{ id: "l1", title: "Using an extinguisher", minutes: 3, body: "Remember PASS: Pull the pin, Aim at the base, Squeeze the handle, Sweep side to side." }],
    quiz: [{ id: "q1", text: "What does the 'A' in PASS stand for?", options: ["Alarm", "Aim at the base", "Alert others"], correct: 1 }],
  },
  {
    id: "onboarding",
    title: "Welcome to Al-Noor Foods",
    category: "Onboarding",
    description: "Company values, policies and your first week.",
    enrolled: 6,
    completed: 4,
    myProgress: 100,
    passScore: 60,
    lessons: [{ id: "l1", title: "Our values", minutes: 4, body: "Serve every guest like family, keep every station clean, and speak up early when something goes wrong." }],
    quiz: [{ id: "q1", text: "When should you report a problem?", options: ["At the end of the month", "Early", "Never"], correct: 1 }],
  },
];

export const getCourse = (id: string) => coursesDemo.find((c) => c.id === id) ?? null;
