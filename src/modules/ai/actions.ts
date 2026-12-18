import "server-only";
import { z } from "zod";
import { hasRole, type Session } from "@/server/auth/session";
import { ApiError } from "@/server/http";
import { decideLeaveRequest } from "@/modules/people/leave-service";
import { assignShift } from "@/modules/shifts/service";
import { createPost } from "@/modules/connect/service";
import { verifyProposal } from "./guard";

/**
 * A proposal the user confirmed in Ora's panel.
 * - The token proves Ora prepared exactly these params, for this user, in this company, in the
 *   last 30 minutes: edited, replayed or borrowed proposals are refused.
 * - It then runs through the normal services, so role and branch checks still apply.
 */
const token = z.string().min(10).max(200);
export const oraActionInput = z.discriminatedUnion("type", [
  z.object({ type: z.literal("leave_decision"), token, params: z.object({ leaveRequestId: z.string().min(1), status: z.enum(["APPROVED", "REJECTED"]) }) }),
  z.object({ type: z.literal("assign_shift"), token, params: z.object({ shiftId: z.string().min(1), employeeId: z.string().min(1) }) }),
  z.object({ type: z.literal("announcement"), token, params: z.object({ title: z.string().trim().min(3).max(160), body: z.string().trim().min(1).max(20000), mustAck: z.boolean(), locationId: z.string().min(1).nullable() }) }),
]);

export async function executeOraAction(session: Session, input: z.infer<typeof oraActionInput>) {
  if (!verifyProposal({ userId: session.userId, companyId: session.companyId, type: input.type, params: input.params }, input.token)) {
    throw new ApiError(403, "This action has expired or was changed. Ask Ora to prepare it again.");
  }
  // Every action Ora can prepare today is a manager action.
  if (!hasRole(session, "MANAGER")) {
    throw new ApiError(403, "You don't have permission for this");
  }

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
