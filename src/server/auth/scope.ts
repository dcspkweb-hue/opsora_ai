import "server-only";
import { db } from "@/server/db";
import type { Session } from "./session";

/** Owner/admin see every branch (null). Managers see only the branches they are scoped to. */
export async function scopeLocationIds(s: Session): Promise<string[] | null> {
  if (s.role === "OWNER" || s.role === "ADMIN") return null;
  const rows = await db.managerScope.findMany({ where: { userId: s.userId, location: { companyId: s.companyId } }, select: { locationId: true } });
  return rows.map((r) => r.locationId);
}
