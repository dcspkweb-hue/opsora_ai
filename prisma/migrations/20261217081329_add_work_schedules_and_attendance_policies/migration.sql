-- CreateEnum
CREATE TYPE "WorkScheduleMode" AS ENUM ('FIXED', 'FLEXIBLE', 'ROTATING', 'UNSCHEDULED');

-- CreateEnum
CREATE TYPE "Weekday" AS ENUM ('MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY');

-- AlterTable
ALTER TABLE "Company" ADD COLUMN     "defaultAttendancePolicyId" TEXT,
ADD COLUMN     "defaultWorkScheduleId" TEXT;

-- AlterTable
ALTER TABLE "Employee" ADD COLUMN     "attendancePolicyId" TEXT,
ADD COLUMN     "workScheduleId" TEXT;

-- CreateTable
CREATE TABLE "WorkSchedule" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "mode" "WorkScheduleMode" NOT NULL DEFAULT 'FIXED',
    "expectedWeeklyMinutes" INTEGER,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkSchedule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkScheduleDay" (
    "id" TEXT NOT NULL,
    "workScheduleId" TEXT NOT NULL,
    "weekday" "Weekday" NOT NULL,
    "isWorkingDay" BOOLEAN NOT NULL DEFAULT true,
    "startTime" TEXT,
    "endTime" TEXT,
    "breakMinutes" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "WorkScheduleDay_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AttendancePolicy" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "gracePeriodMinutes" INTEGER NOT NULL DEFAULT 5,
    "earlyDepartureGraceMinutes" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AttendancePolicy_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "WorkSchedule_companyId_isActive_idx" ON "WorkSchedule"("companyId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "WorkSchedule_companyId_name_key" ON "WorkSchedule"("companyId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "WorkScheduleDay_workScheduleId_weekday_key" ON "WorkScheduleDay"("workScheduleId", "weekday");

-- CreateIndex
CREATE INDEX "AttendancePolicy_companyId_isActive_idx" ON "AttendancePolicy"("companyId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "AttendancePolicy_companyId_name_key" ON "AttendancePolicy"("companyId", "name");

-- AddForeignKey
ALTER TABLE "Company" ADD CONSTRAINT "Company_defaultWorkScheduleId_fkey" FOREIGN KEY ("defaultWorkScheduleId") REFERENCES "WorkSchedule"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Company" ADD CONSTRAINT "Company_defaultAttendancePolicyId_fkey" FOREIGN KEY ("defaultAttendancePolicyId") REFERENCES "AttendancePolicy"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Employee" ADD CONSTRAINT "Employee_workScheduleId_fkey" FOREIGN KEY ("workScheduleId") REFERENCES "WorkSchedule"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Employee" ADD CONSTRAINT "Employee_attendancePolicyId_fkey" FOREIGN KEY ("attendancePolicyId") REFERENCES "AttendancePolicy"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkSchedule" ADD CONSTRAINT "WorkSchedule_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkScheduleDay" ADD CONSTRAINT "WorkScheduleDay_workScheduleId_fkey" FOREIGN KEY ("workScheduleId") REFERENCES "WorkSchedule"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttendancePolicy" ADD CONSTRAINT "AttendancePolicy_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
