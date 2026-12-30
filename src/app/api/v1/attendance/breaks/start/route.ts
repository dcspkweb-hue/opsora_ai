import { route } from "@/server/http";
import { startBreak, startBreakInput } from "@/modules/attendance/breaks";

export const POST = route(async ({ req, session }) => {
  let notes: string | undefined;
  try {
    const raw = await req.json();
    const parsed = startBreakInput.parse(raw);
    notes = parsed.notes;
  } catch {
    // Allow empty body on quick Start Break button click.
  }
  return startBreak(session.companyId, session.employeeId ?? null, notes);
});
