-- Create WorkScheduleBreak table for multiple scheduled break periods per workday
CREATE TABLE IF NOT EXISTS "WorkScheduleBreak" (
    "id" TEXT NOT NULL,
    "workScheduleDayId" TEXT NOT NULL,
    "label" TEXT,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "durationMinutes" INTEGER NOT NULL,

    CONSTRAINT "WorkScheduleBreak_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "WorkScheduleBreak_workScheduleDayId_idx"
ON "WorkScheduleBreak"("workScheduleDayId");

DO $$ BEGIN
    ALTER TABLE "WorkScheduleBreak"
    ADD CONSTRAINT "WorkScheduleBreak_workScheduleDayId_fkey"
    FOREIGN KEY ("workScheduleDayId") REFERENCES "WorkScheduleDay"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

-- Create AttendanceBreak table for actual employee break tracking
CREATE TABLE IF NOT EXISTS "AttendanceBreak" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "attendanceId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "endedAt" TIMESTAMP(3),
    "durationMinutes" INTEGER,
    "source" TEXT NOT NULL DEFAULT 'web',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AttendanceBreak_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "AttendanceBreak_companyId_attendanceId_idx"
ON "AttendanceBreak"("companyId", "attendanceId");

CREATE INDEX IF NOT EXISTS "AttendanceBreak_companyId_employeeId_startedAt_idx"
ON "AttendanceBreak"("companyId", "employeeId", "startedAt");

-- Enforce at most one active (unended) break per attendance session
CREATE UNIQUE INDEX IF NOT EXISTS "AttendanceBreak_one_active_per_attendance_key"
ON "AttendanceBreak"("attendanceId")
WHERE "endedAt" IS NULL;

DO $$ BEGIN
    ALTER TABLE "AttendanceBreak"
    ADD CONSTRAINT "AttendanceBreak_companyId_fkey"
    FOREIGN KEY ("companyId") REFERENCES "Company"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "AttendanceBreak"
    ADD CONSTRAINT "AttendanceBreak_attendanceId_fkey"
    FOREIGN KEY ("attendanceId") REFERENCES "Attendance"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "AttendanceBreak"
    ADD CONSTRAINT "AttendanceBreak_employeeId_fkey"
    FOREIGN KEY ("employeeId") REFERENCES "Employee"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;
