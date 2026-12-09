
import type { RosterShift, ShiftsBoard } from "./types";

const locations = [
  { id: "demo-gulberg", name: "Gulberg" },
  { id: "demo-dha", name: "DHA Phase 6" },
  { id: "demo-johar", name: "Johar Town" },
  { id: "demo-bahria", name: "Bahria Town" },
];

const locationIdByName = Object.fromEntries(
  locations.map((location) => [location.name, location.id]),
);

const employees = [
  { id: "e1", name: "Usman Tariq", role: "Cashier", branch: "Gulberg" },
  { id: "e2", name: "Ayesha Mirza", role: "Waiter", branch: "Johar Town" },
  { id: "e3", name: "Hamza Javed", role: "Line Cook", branch: "DHA Phase 6" },
  { id: "e4", name: "Fatima Javed", role: "Waiter", branch: "Bahria Town" },
  { id: "e5", name: "Bilal Aslam", role: "Rider", branch: "Gulberg" },
  { id: "e6", name: "Sobia Chaudhry", role: "Cashier", branch: "Gulberg" },
  { id: "e7", name: "Omar Khan", role: "Chef", branch: "Bahria Town" },
  { id: "e8", name: "Rabia Ahmed", role: "Supervisor", branch: "Johar Town" },
];

// d = day 10–18, e = evening 16–00, n = night 22–06, - = off
const pattern = ["dde-edd", "deedd-d", "-dddeed", "eed-d-d", "d-dddee", "dd-ddde", "eee-dde", "ddd-ddd"];

const times = {
  d: ["10:00", "18:00", "day"],
  e: ["16:00", "00:00", "evening"],
  n: ["22:00", "06:00", "night"],
} as const;

const shifts: RosterShift[] = employees.flatMap((emp, ei) =>
  pattern[ei].split("").flatMap((k, day) => {
    if (k === "-") return [];

    const [start, end, kind] = times[k as keyof typeof times];

    return [{
      id: `s-${emp.id}-${day}`,
      employeeId: emp.id,
      locationId: locationIdByName[emp.branch],
      day,
      start,
      end,
      kind,
      branch: emp.branch,
      role: emp.role,
      clash: emp.id === "e4" && day === 3,
    }];
  }),
);

shifts.push(
  { id: "o1", employeeId: null, locationId: "demo-bahria", day: 1, start: "16:00", end: "00:00", kind: "evening", branch: "Bahria Town", role: "Waiter" },
  { id: "o2", employeeId: null, locationId: "demo-bahria", day: 2, start: "16:00", end: "00:00", kind: "evening", branch: "Bahria Town", role: "Rider" },
  { id: "o3", employeeId: null, locationId: "demo-dha", day: 3, start: "16:00", end: "00:00", kind: "evening", branch: "DHA Phase 6", role: "Line Cook" },
  { id: "o4", employeeId: null, locationId: "demo-johar", day: 5, start: "10:00", end: "18:00", kind: "day", branch: "Johar Town", role: "Cashier" },
);

export const shiftsDemo: ShiftsBoard = {
  weekLabel: "Sat 05 Dec – Fri 11 Dec",
  weekStart: "2026-12-05",
  days: ["Sat 5", "Sun 6", "Mon 7", "Tue 8", "Wed 9", "Thu 10", "Fri 11"],
  branches: locations.map((location) => location.name),
  locations,
  employees: employees.map((employee) => ({
    ...employee,
    locationId: locationIdByName[employee.branch],
    hours: shifts.filter((shift) => shift.employeeId === employee.id).length * 8,
  })),
  shifts,
  live: [
    { id: "l1", name: "Usman Tariq", branch: "Gulberg", time: "09:02", method: "GPS", status: "on-time" },
    { id: "l2", name: "Ayesha Mirza", branch: "Johar Town", time: "09:14", method: "Selfie", status: "late", minutesLate: 14 },
    { id: "l3", name: "Bilal Aslam", branch: "Gulberg", time: "09:58", method: "Biometric", status: "on-time" },
    { id: "l4", name: "Rabia Ahmed", branch: "Johar Town", time: null, method: null, status: "missing" },
    { id: "l5", name: "Hamza Javed", branch: "DHA Phase 6", time: "09:55", method: "Kiosk", status: "on-break" },
  ],
  myAttendance: null,
  swaps: [
    { id: "w1", from: "Ayesha Mirza", to: "Fatima Javed", shift: "Sun 6 · 16:00–00:00", reason: "Family event" },
    { id: "w2", from: "Bilal Aslam", to: "Usman Tariq", shift: "Thu 10 · 10:00–18:00", reason: "University exam" },
  ],
  kpis: { scheduledHours: 1184, openShifts: 4, overtimeHours: 62, coverage: 91 },
};

// import type { RosterShift, ShiftsBoard } from "./types";

// /** Demo roster for the UI. TODO(phase 1): build this from `listShifts()` + attendance in service.ts. */
// const employees = [
//   { id: "e1", name: "Usman Tariq", role: "Cashier", branch: "Gulberg" },
//   { id: "e2", name: "Ayesha Mirza", role: "Waiter", branch: "Johar Town" },
//   { id: "e3", name: "Hamza Javed", role: "Line Cook", branch: "DHA Phase 6" },
//   { id: "e4", name: "Fatima Javed", role: "Waiter", branch: "Bahria Town" },
//   { id: "e5", name: "Bilal Aslam", role: "Rider", branch: "Gulberg" },
//   { id: "e6", name: "Sobia Chaudhry", role: "Cashier", branch: "Gulberg" },
//   { id: "e7", name: "Omar Khan", role: "Chef", branch: "Bahria Town" },
//   { id: "e8", name: "Rabia Ahmed", role: "Supervisor", branch: "Johar Town" },
// ];
// // d = day 10–18, e = evening 16–00, n = night 22–06, - = off
// const pattern = ["dde-edd", "deedd-d", "-dddeed", "eed-d-d", "d-dddee", "dd-ddde", "eee-dde", "ddd-ddd"];
// const times = { d: ["10:00", "18:00", "day"], e: ["16:00", "00:00", "evening"], n: ["22:00", "06:00", "night"] } as const;

// const shifts: RosterShift[] = employees.flatMap((emp, ei) =>
//   pattern[ei].split("").flatMap((k, day) => {
//     if (k === "-") return [];
//     const [start, end, kind] = times[k as keyof typeof times];
//     return [{ id: `s-${emp.id}-${day}`, employeeId: emp.id, day, start, end, kind, branch: emp.branch, role: emp.role, clash: emp.id === "e4" && day === 3 }];
//   }),
// );
// shifts.push(
//   { id: "o1", employeeId: null, day: 1, start: "16:00", end: "00:00", kind: "evening", branch: "Bahria Town", role: "Waiter" },
//   { id: "o2", employeeId: null, day: 2, start: "16:00", end: "00:00", kind: "evening", branch: "Bahria Town", role: "Rider" },
//   { id: "o3", employeeId: null, day: 3, start: "16:00", end: "00:00", kind: "evening", branch: "DHA Phase 6", role: "Line Cook" },
//   { id: "o4", employeeId: null, day: 5, start: "10:00", end: "18:00", kind: "day", branch: "Johar Town", role: "Cashier" },
// );

// export const shiftsDemo: ShiftsBoard = {
//   weekLabel: "Sat 05 Dec – Fri 11 Dec",
//   days: ["Sat 5", "Sun 6", "Mon 7", "Tue 8", "Wed 9", "Thu 10", "Fri 11"],
//   branches: ["Gulberg", "DHA Phase 6", "Johar Town", "Bahria Town"],
//   employees: employees.map((e) => ({ ...e, hours: shifts.filter((s) => s.employeeId === e.id).length * 8 })),
//   shifts,
//   live: [
//     { id: "l1", name: "Usman Tariq", branch: "Gulberg", time: "09:02", method: "GPS", status: "on-time" },
//     { id: "l2", name: "Ayesha Mirza", branch: "Johar Town", time: "09:14", method: "Selfie", status: "late", minutesLate: 14 },
//     { id: "l3", name: "Bilal Aslam", branch: "Gulberg", time: "09:58", method: "Biometric", status: "on-time" },
//     { id: "l4", name: "Rabia Ahmed", branch: "Johar Town", time: null, method: null, status: "missing" },
//     { id: "l5", name: "Hamza Javed", branch: "DHA Phase 6", time: "09:55", method: "Kiosk", status: "on-break" },
//   ],
//   swaps: [
//     { id: "w1", from: "Ayesha Mirza", to: "Fatima Javed", shift: "Sun 6 · 16:00–00:00", reason: "Family event" },
//     { id: "w2", from: "Bilal Aslam", to: "Usman Tariq", shift: "Thu 10 · 10:00–18:00", reason: "University exam" },
//   ],
//   kpis: { scheduledHours: 1184, openShifts: 4, overtimeHours: 62, coverage: 91 },
// };
