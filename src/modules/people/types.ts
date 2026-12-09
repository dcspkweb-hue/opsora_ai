
export type EmployeeStatus = "Active" | "On leave" | "Probation" | "Exited";

export type Person = {
  id: string;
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
  documents: {
    name: string;
    status: "ok" | "expiring" | "missing";
    note?: string;
  }[];
};
export type LeaveType = "Annual" | "Sick" | "Casual" | "Unpaid";
export type LeaveRequest = { id: string; employee: string; type: LeaveType; from: string; to: string; days: number; reason: string; status: "Pending" | "Approved" | "Rejected" };
