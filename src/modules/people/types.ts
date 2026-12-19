
export type EmployeeStatus = "Active" | "On leave" | "Probation" | "Exited";

export type Person = {
  id: string;
  workScheduleId: string | null;
  attendancePolicyId: string | null;
  name: string;
  jobTitle: string;
  branch: string;
  department: string;
  phone: string;
  email: string;
  joined: string;
  status: EmployeeStatus;
  manager: string;
  salaryPKR: number | null;
  leaveLeft: number | null;
  attendance: number | null;
  rating: number | null;
  /** Photo the employee uploaded from "My profile" (null when they have none or no account). */
  avatarUrl?: string | null;
  documents: {
    id?: string;
    name: string;
    status: "ok" | "expiring" | "missing";
    note?: string;
    fileUrl?: string;
  }[];
};
export type LeaveType = "Annual" | "Sick" | "Casual" | "Unpaid";
export type LeaveRequest = { id: string; employee: string; type: LeaveType; from: string; to: string; days: number; reason: string; status: "Pending" | "Approved" | "Rejected" };
