-- CreateEnum
CREATE TYPE "BiometricConnectionType" AS ENUM ('ADMS', 'CLOUD', 'LOCAL_AGENT');

-- CreateEnum
CREATE TYPE "BiometricDeviceStatus" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "BiometricAgentStatus" AS ENUM ('ACTIVE', 'REVOKED');

-- CreateEnum
CREATE TYPE "BiometricPunchStatus" AS ENUM ('PENDING', 'PROCESSED', 'IGNORED', 'FAILED');

-- CreateTable
CREATE TABLE "BiometricDevice" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "locationId" TEXT,
    "agentId" TEXT,
    "name" TEXT NOT NULL,
    "vendor" TEXT NOT NULL DEFAULT 'ZKTECO',
    "deviceModel" TEXT,
    "serialNumber" TEXT,
    "externalDeviceId" TEXT,
    "connectionType" "BiometricConnectionType" NOT NULL,
    "status" "BiometricDeviceStatus" NOT NULL DEFAULT 'INACTIVE',
    "ipAddress" TEXT,
    "port" INTEGER,
    "lastSeenAt" TIMESTAMP(3),
    "config" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BiometricDevice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BiometricAgent" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "version" TEXT,
    "status" "BiometricAgentStatus" NOT NULL DEFAULT 'ACTIVE',
    "lastSeenAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BiometricAgent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BiometricEmployeeMapping" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "deviceId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "pin" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BiometricEmployeeMapping_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BiometricPunch" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "deviceId" TEXT NOT NULL,
    "agentId" TEXT,
    "attendanceId" TEXT,
    "eventKey" TEXT NOT NULL,
    "pin" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "punchType" TEXT,
    "status" "BiometricPunchStatus" NOT NULL DEFAULT 'PENDING',
    "rawPayload" JSONB,
    "errorMessage" TEXT,
    "processedAt" TIMESTAMP(3),

    CONSTRAINT "BiometricPunch_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BiometricDevice_companyId_status_idx" ON "BiometricDevice"("companyId", "status");

-- CreateIndex
CREATE INDEX "BiometricDevice_locationId_idx" ON "BiometricDevice"("locationId");

-- CreateIndex
CREATE INDEX "BiometricDevice_agentId_idx" ON "BiometricDevice"("agentId");

-- CreateIndex
CREATE UNIQUE INDEX "BiometricDevice_companyId_serialNumber_key" ON "BiometricDevice"("companyId", "serialNumber");

-- CreateIndex
CREATE UNIQUE INDEX "BiometricAgent_tokenHash_key" ON "BiometricAgent"("tokenHash");

-- CreateIndex
CREATE INDEX "BiometricAgent_companyId_status_idx" ON "BiometricAgent"("companyId", "status");

-- CreateIndex
CREATE INDEX "BiometricEmployeeMapping_companyId_employeeId_idx" ON "BiometricEmployeeMapping"("companyId", "employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "BiometricEmployeeMapping_deviceId_pin_key" ON "BiometricEmployeeMapping"("deviceId", "pin");

-- CreateIndex
CREATE INDEX "BiometricPunch_companyId_occurredAt_idx" ON "BiometricPunch"("companyId", "occurredAt");

-- CreateIndex
CREATE INDEX "BiometricPunch_deviceId_status_idx" ON "BiometricPunch"("deviceId", "status");

-- CreateIndex
CREATE INDEX "BiometricPunch_companyId_status_idx" ON "BiometricPunch"("companyId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "BiometricPunch_deviceId_eventKey_key" ON "BiometricPunch"("deviceId", "eventKey");

-- AddForeignKey
ALTER TABLE "BiometricDevice" ADD CONSTRAINT "BiometricDevice_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BiometricDevice" ADD CONSTRAINT "BiometricDevice_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BiometricDevice" ADD CONSTRAINT "BiometricDevice_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "BiometricAgent"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BiometricAgent" ADD CONSTRAINT "BiometricAgent_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BiometricEmployeeMapping" ADD CONSTRAINT "BiometricEmployeeMapping_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BiometricEmployeeMapping" ADD CONSTRAINT "BiometricEmployeeMapping_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "BiometricDevice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BiometricEmployeeMapping" ADD CONSTRAINT "BiometricEmployeeMapping_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BiometricPunch" ADD CONSTRAINT "BiometricPunch_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BiometricPunch" ADD CONSTRAINT "BiometricPunch_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "BiometricDevice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BiometricPunch" ADD CONSTRAINT "BiometricPunch_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "BiometricAgent"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BiometricPunch" ADD CONSTRAINT "BiometricPunch_attendanceId_fkey" FOREIGN KEY ("attendanceId") REFERENCES "Attendance"("id") ON DELETE SET NULL ON UPDATE CASCADE;
