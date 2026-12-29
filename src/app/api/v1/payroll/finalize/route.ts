import { z } from "zod";
import { route } from "@/server/http";
import { finalizePayroll, monthInput } from "@/modules/payroll/service";

const input = monthInput.extend({ reopen: z.boolean().default(false) });

/** POST { month, reopen? }: lock the month, or open it again. Owners and admins. */
export const POST = route(async ({ req, session }) => {
  const { month, reopen } = input.parse(await req.json());
  return finalizePayroll(session, month, reopen);
}, { minRole: "ADMIN" });
