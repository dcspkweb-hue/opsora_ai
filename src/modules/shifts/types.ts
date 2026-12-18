export type ShiftKind = "day" | "evening" | "night";

export type RosterLocation = {
  id: string;
  name: string;
};

export type RosterShift = {
  id: string;
  employeeId: string | null;
  locationId: string;
  day: number;
  start: string;
  end: string;
  kind: ShiftKind;
  branch: string;
  role: string;
  clash?: boolean;
};

export type RosterEmployee = {
  id: string;
  name: string;
  role: string;
  branch: string;
  locationId: string | null;
  hours: number;
};

export type ClockStatus = "on-time" | "late" | "missing" | "on-break";

export type LiveClock = {
  id: string;
  name: string;
  branch: string;
  time: string | null;
  method: "GPS" | "Selfie" | "Biometric" | "Kiosk" | "Web" | null;
  status: ClockStatus;
  minutesLate?: number;
};

export type SwapRequest = {
  id: string;
  from: string;
  to: string;
  shift: string;
  reason: string;
};

export type MyAttendance = {
  id: string;
  clockIn: string;
  /** web | mobile | biometric | kiosk */
  source: string;
};

export type ShiftsBoard = {
  weekLabel: string;
  weekStart: string;
  days: string[];
  branches: string[];
  locations: RosterLocation[];
  employees: RosterEmployee[];
  shifts: RosterShift[];
  live: LiveClock[];
  myAttendance: MyAttendance | null;
  swaps: SwapRequest[];
  kpis: {
    scheduledHours: number;
    openShifts: number;
    overtimeHours: number | null;
    coverage: number | null;
    /** Assigned shifts that have started this week, and how many were attended. */
    startedShifts?: number;
    attendedShifts?: number;
  };
};


