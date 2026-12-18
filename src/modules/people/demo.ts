import type { LeaveRequest, Person } from "./types";

/** Demo directory. TODO(phase 1): load from `listEmployees()` (Prisma) in service.ts. */
const base: [string, string, string, string, string, Person["status"], number, number, number][] = [
  ["Usman Tariq", "Cashier", "Gulberg", "Front of House", "2024-03-11", "Active", 45000, 96, 4.8],
  ["Ayesha Mirza", "Waiter", "Johar Town", "Front of House", "2025-01-06", "Active", 42000, 88, 4.1],
  ["Hamza Javed", "Line Cook", "DHA Phase 6", "Kitchen", "2023-08-20", "Active", 48000, 94, 4.4],
  ["Fatima Javed", "Waiter", "Bahria Town", "Front of House", "2025-06-02", "On leave", 42000, 90, 4.0],
  ["Bilal Aslam", "Rider", "Gulberg", "Delivery", "2024-02-14", "Active", 40000, 92, 4.6],
  ["Rabia Ahmed", "Branch Supervisor", "Johar Town", "Management", "2022-11-01", "Active", 95000, 89, 4.3],
  ["Omar Khan", "Chef", "Bahria Town", "Kitchen", "2023-05-15", "Active", 70000, 93, 4.5],
  ["Sobia Chaudhry", "Cashier", "Gulberg", "Front of House", "2025-09-01", "Probation", 45000, 85, 3.9],
  ["Zain Ahmed", "Rider", "DHA Phase 6", "Delivery", "2024-07-19", "Active", 40000, 91, 4.2],
  ["Maryam Javed", "Waiter", "Gulberg", "Front of House", "2023-12-03", "Active", 42000, 95, 4.7],
];

export const peopleDemo: Person[] = base.map(([name, jobTitle, branch, department, joined, status, salaryPKR, attendance, rating], i) => ({
  id: `p${i + 1}`,
  workScheduleId: null,
  attendancePolicyId: null,
  name,
  jobTitle,
  branch,
  department,
  joined,
  status,
  salaryPKR,
  attendance,
  rating,
  phone: `0300-${String(1234567 + i * 1111).slice(0, 7)}`,
  email: `${name.split(" ")[0].toLowerCase()}@alnoor.demo`,
  manager: department === "Management" ? "Ahmed Raza" : "Sana Malik",
  leaveLeft: 14 - (i % 6),
  documents: [
    { name: "CNIC copy", status: "ok" },
    { name: "Employment contract", status: i === 7 ? "missing" : "ok" },
    { name: "Medical certificate", status: i % 3 === 0 ? "expiring" : "ok", note: i % 3 === 0 ? "Expires in 20 days" : undefined },
  ],
}));

export const leaveDemo: LeaveRequest[] = [
  { id: "lv1", employee: "Fatima Javed", type: "Annual", from: "2026-12-08", to: "2026-12-10", days: 3, reason: "Family wedding in Faisalabad", status: "Pending" },
  { id: "lv2", employee: "Hamza Javed", type: "Sick", from: "2026-12-07", to: "2026-12-08", days: 2, reason: "Fever", status: "Pending" },
  { id: "lv3", employee: "Usman Tariq", type: "Casual", from: "2026-12-14", to: "2026-12-14", days: 1, reason: "Personal work", status: "Pending" },
  { id: "lv4", employee: "Maryam Javed", type: "Annual", from: "2026-11-24", to: "2026-11-26", days: 3, reason: "Travel", status: "Approved" },
];
