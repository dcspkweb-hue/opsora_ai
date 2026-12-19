-- Add dedicated breakMinutes column to Shift
ALTER TABLE "Shift" ADD COLUMN IF NOT EXISTS "breakMinutes" INTEGER NOT NULL DEFAULT 0;

-- Backfill breakMinutes from legacy "Break: <N> min" notes without overwriting other notes
UPDATE "Shift"
SET "breakMinutes" = CAST(SUBSTRING("notes" FROM '^Break: ([0-9]+) min$') AS INTEGER)
WHERE "notes" ~ '^Break: [0-9]+ min$';

-- Prevent concurrent duplicate open clock-ins per employee per company
CREATE UNIQUE INDEX IF NOT EXISTS "Attendance_companyId_employeeId_open_key"
ON "Attendance"("companyId", "employeeId")
WHERE "clockOut" IS NULL;
