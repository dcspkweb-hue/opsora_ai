/**
 * Safe dry-run backfill script for historical Attendance -> Shift association.
 * Reads Attendance records with shiftId = null and reports candidate Shift matches
 * without modifying any database records.
 *
 * Usage: npx tsx scripts/backfill-attendance-shifts.ts
 */
import "dotenv/config";
import { db } from "../src/server/db";
import { selectMatchingShift } from "../src/modules/shifts/service";

async function main() {
  const unlinked = await db.attendance.findMany({
    where: { shiftId: null },
    select: {
      id: true,
      companyId: true,
      employeeId: true,
      clockIn: true,
      clockOut: true,
    },
    orderBy: { clockIn: "desc" },
    take: 500,
  });

  let matched = 0;
  let unmatched = 0;

  for (const row of unlinked) {
    const windowStart = new Date(row.clockIn.getTime() - 12 * 60 * 60_000);
    const windowEnd = new Date(row.clockIn.getTime() + 12 * 60 * 60_000);

    const candidates = await db.shift.findMany({
      where: {
        companyId: row.companyId,
        employeeId: row.employeeId,
        status: { not: "CANCELLED" },
        startsAt: { gte: windowStart, lte: windowEnd },
      },
      select: { id: true, startsAt: true, endsAt: true },
    });

    const match = selectMatchingShift(candidates, row.clockIn);
    if (match) {
      matched += 1;
      console.log(
        `[DRY-RUN MATCH] attendance=${row.id} employee=${row.employeeId} clockIn=${row.clockIn.toISOString()} -> shift=${match.id}`,
      );
    } else {
      unmatched += 1;
    }
  }

  console.log(
    `Dry-run complete: ${unlinked.length} unlinked attendance record(s) inspected, ${matched} matchable, ${unmatched} without a matching shift.`,
  );
  await db.$disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
