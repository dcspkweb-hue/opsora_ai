export type BranchScore = { name: string; score: number; attendance: number; late: number; overtime: number; labourCost: number };
export type DrillRow = { name: string; role: string; scheduled: number; attended: number; late: number; overtime: number };

/** Demo analytics. TODO(phase 1): compute from shifts/attendance with Prisma groupBy queries. */
export const branchScoresDemo: BranchScore[] = [
  { name: "Gulberg", score: 92, attendance: 95, late: 3.1, overtime: 22, labourCost: 16.4 },
  { name: "DHA Phase 6", score: 88, attendance: 93, late: 4.0, overtime: 31, labourCost: 17.2 },
  { name: "Model Town", score: 84, attendance: 91, late: 4.4, overtime: 18, labourCost: 17.9 },
  { name: "Bahria Town", score: 79, attendance: 88, late: 5.2, overtime: 26, labourCost: 18.6 },
  { name: "Johar Town", score: 71, attendance: 85, late: 6.8, overtime: 44, labourCost: 19.8 },
  { name: "Cantt", score: 68, attendance: 84, late: 7.1, overtime: 15, labourCost: 20.3 },
];

export const overtimeHeatDemo: number[][] = [
  [2, 3, 1, 4, 6, 8, 5],
  [3, 4, 4, 5, 7, 9, 6],
  [1, 2, 2, 3, 5, 6, 4],
  [4, 4, 5, 6, 8, 9, 7],
  [6, 7, 7, 8, 9, 10, 9],
  [1, 1, 2, 2, 4, 5, 3],
];

export const drillDemo: DrillRow[] = [
  { name: "Ayesha Mirza", role: "Waiter", scheduled: 22, attended: 19, late: 5, overtime: 14 },
  { name: "Rabia Ahmed", role: "Supervisor", scheduled: 24, attended: 21, late: 2, overtime: 12 },
  { name: "Imran Qureshi", role: "Line Cook", scheduled: 22, attended: 20, late: 3, overtime: 9 },
  { name: "Areeba Qureshi", role: "Cashier", scheduled: 20, attended: 20, late: 1, overtime: 6 },
  { name: "Hira Sheikh", role: "Waiter", scheduled: 21, attended: 18, late: 4, overtime: 3 },
];
