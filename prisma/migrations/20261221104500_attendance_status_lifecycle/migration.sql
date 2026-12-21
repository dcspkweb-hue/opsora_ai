-- Create AttendanceStatus enum
DO $$ BEGIN
  CREATE TYPE "AttendanceStatus" AS ENUM ('OPEN', 'COMPLETED', 'MISSING_CHECKOUT');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- Add status column to Attendance
ALTER TABLE "Attendance"
ADD COLUMN IF NOT EXISTS "status" "AttendanceStatus" NOT NULL DEFAULT 'OPEN';

-- Backfill existing completed records
UPDATE "Attendance"
SET "status" = 'COMPLETED'
WHERE "clockOut" IS NOT NULL AND "status" = 'OPEN';

-- Replace partial unique index to enforce one OPEN attendance per employee per company
DROP INDEX IF EXISTS "Attendance_one_open_per_employee";
DROP INDEX IF EXISTS "Attendance_companyId_employeeId_open_key";
CREATE UNIQUE INDEX "Attendance_companyId_employeeId_open_key"
ON "Attendance"("companyId", "employeeId")
WHERE "status" = 'OPEN';
