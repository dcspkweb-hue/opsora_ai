import "server-only";
import { z } from "zod";
import type { Session } from "@/server/auth/session";
import { decideLeaveRequest } from "@/modules/people/leave-service";
import { assignShift } from "@/modules/shifts/service";
import { createPost } from "@/modules/connect/service";

/** A proposal the user confirmed in Ora's panel. Runs through the normal services, so role and branch checks still apply. */
export const oraActionInput = z.discriminatedUnion("type", [
  z.object({ type: z.literal("leave_decision"), params: z.object({ leaveRequestId: z.string().min(1), status: z.enum(["APPROVED", "REJECTED"]) }) }),
  z.object({ type: z.literal("assign_shift"), params: z.object({ shiftId: z.string().min(1), employeeId: z.string().min(1) }) }),
  z.object({ type: z.literal("announcement"), params: z.object({ title: z.string().trim().min(3).max(160), body: z.string().trim().min(1).max(20000), mustAck: z.boolean(), locationId: z.string().min(1).nullable() }) }),
]);

export async function executeOraAction(session: Session, input: z.infer<typeof oraActionInput>) {
  switch (input.type) {
    case "leave_decision":
      await decideLeaveRequest(session.companyId, session.userId, session.role, input.params.leaveRequestId, input.params.status);
      return { ok: true, message: input.params.status === "APPROVED" ? "Leave approved." : "Leave rejected." };
    case "assign_shift":
      await assignShift(session.companyId, session.userId, session.role, input.params.shiftId, input.params.employeeId);
      return { ok: true, message: "Shift assigned." };
    case "announcement":
      await createPost(session, input.params);
      return { ok: true, message: "Announcement published." };
  }
}
