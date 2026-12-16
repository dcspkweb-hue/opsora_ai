-- CreateEnum
CREATE TYPE "AttendanceDeviceStatus" AS ENUM ('ACTIVE', 'DISABLED');

-- CreateEnum
CREATE TYPE "AttendanceConnectionType" AS ENUM ('AGENT', 'ADMS', 'CLOUD');

-- CreateTable
CREATE TABLE "AttendanceDevice" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "locationId" TEXT,
    "name" TEXT NOT NULL,
    "connectionType" "AttendanceConnectionType" NOT NULL DEFAULT 'AGENT',
    "vendor" TEXT NOT NULL DEFAULT 'zkteco',
    "model" TEXT,
    "serialNumber" TEXT,
    "status" "AttendanceDeviceStatus" NOT NULL DEFAULT 'ACTIVE',
    "allowedIps" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "apiKeyHash" TEXT,
    "apiKeyPrefix" TEXT,
    "keyRotatedAt" TIMESTAMP(3),
    "cloudProvider" TEXT,
    "cloudExternalId" TEXT,
    "lastSeenAt" TIMESTAMP(3),
    "lastPunchAt" TIMESTAMP(3),
    "agentVersion" TEXT,
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AttendanceDevice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeviceUserMap" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "deviceId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "pin" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DeviceUserMap_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AttendanceRawLog" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "deviceId" TEXT NOT NULL,
    "channel" "AttendanceConnectionType" NOT NULL,
    "pin" TEXT NOT NULL,
    "punchedAt" TIMESTAMP(3) NOT NULL,
    "verifyMode" INTEGER,
    "deviceState" INTEGER,
    "result" TEXT NOT NULL,
    "employeeId" TEXT,
    "attendanceId" TEXT,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AttendanceRawLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AttendanceDevice_apiKeyHash_key" ON "AttendanceDevice"("apiKeyHash");

-- CreateIndex
CREATE INDEX "AttendanceDevice_companyId_idx" ON "AttendanceDevice"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "AttendanceDevice_id_companyId_key" ON "AttendanceDevice"("id", "companyId");

-- CreateIndex
CREATE UNIQUE INDEX "AttendanceDevice_companyId_serialNumber_key" ON "AttendanceDevice"("companyId", "serialNumber");

-- CreateIndex
CREATE INDEX "DeviceUserMap_companyId_employeeId_idx" ON "DeviceUserMap"("companyId", "employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "DeviceUserMap_deviceId_pin_key" ON "DeviceUserMap"("deviceId", "pin");

-- CreateIndex
CREATE UNIQUE INDEX "DeviceUserMap_deviceId_employeeId_key" ON "DeviceUserMap"("deviceId", "employeeId");

-- CreateIndex
CREATE INDEX "AttendanceRawLog_companyId_punchedAt_idx" ON "AttendanceRawLog"("companyId", "punchedAt");

-- CreateIndex
CREATE INDEX "AttendanceRawLog_deviceId_pin_result_idx" ON "AttendanceRawLog"("deviceId", "pin", "result");

-- CreateIndex
CREATE UNIQUE INDEX "AttendanceRawLog_deviceId_pin_punchedAt_key" ON "AttendanceRawLog"("deviceId", "pin", "punchedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Employee_id_companyId_key" ON "Employee"("id", "companyId");

-- AddForeignKey
ALTER TABLE "AttendanceDevice" ADD CONSTRAINT "AttendanceDevice_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttendanceDevice" ADD CONSTRAINT "AttendanceDevice_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeviceUserMap" ADD CONSTRAINT "DeviceUserMap_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeviceUserMap" ADD CONSTRAINT "DeviceUserMap_deviceId_companyId_fkey" FOREIGN KEY ("deviceId", "companyId") REFERENCES "AttendanceDevice"("id", "companyId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeviceUserMap" ADD CONSTRAINT "DeviceUserMap_employeeId_companyId_fkey" FOREIGN KEY ("employeeId", "companyId") REFERENCES "Employee"("id", "companyId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttendanceRawLog" ADD CONSTRAINT "AttendanceRawLog_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttendanceRawLog" ADD CONSTRAINT "AttendanceRawLog_deviceId_companyId_fkey" FOREIGN KEY ("deviceId", "companyId") REFERENCES "AttendanceDevice"("id", "companyId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttendanceRawLog" ADD CONSTRAINT "AttendanceRawLog_attendanceId_fkey" FOREIGN KEY ("attendanceId") REFERENCES "Attendance"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- ADMS devices identify themselves only by serial number, so an ADMS serial must be
-- unique across ALL companies; otherwise one tenant could receive another's punches.
CREATE UNIQUE INDEX "AttendanceDevice_adms_serial_global"
ON "AttendanceDevice" ("serialNumber")
WHERE "connectionType" = 'ADMS' AND "serialNumber" IS NOT NULL;
