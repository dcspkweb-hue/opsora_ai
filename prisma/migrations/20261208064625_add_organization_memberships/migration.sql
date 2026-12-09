-- AlterTable
ALTER TABLE "AuthSession" ADD COLUMN     "activeMembershipId" TEXT;

-- CreateTable
CREATE TABLE "OrganizationMember" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'EMPLOYEE',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OrganizationMember_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OrganizationMember_companyId_role_idx" ON "OrganizationMember"("companyId", "role");

-- CreateIndex
CREATE INDEX "OrganizationMember_userId_isActive_idx" ON "OrganizationMember"("userId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "OrganizationMember_userId_companyId_key" ON "OrganizationMember"("userId", "companyId");

-- CreateIndex
CREATE INDEX "AuthSession_activeMembershipId_idx" ON "AuthSession"("activeMembershipId");

-- AddForeignKey
ALTER TABLE "AuthSession" ADD CONSTRAINT "AuthSession_activeMembershipId_fkey" FOREIGN KEY ("activeMembershipId") REFERENCES "OrganizationMember"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrganizationMember" ADD CONSTRAINT "OrganizationMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrganizationMember" ADD CONSTRAINT "OrganizationMember_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill organization memberships for all existing users.
INSERT INTO "OrganizationMember" (
    "id",
    "userId",
    "companyId",
    "role",
    "isActive",
    "createdAt",
    "updatedAt"
)
SELECT
    'om_' || md5(u."id" || ':' || u."companyId"),
    u."id",
    u."companyId",
    u."role",
    u."isActive",
    u."createdAt",
    u."createdAt"
FROM "User" u
ON CONFLICT ("userId", "companyId") DO NOTHING;

-- Associate existing sessions with their user's current company membership.
UPDATE "AuthSession" s
SET "activeMembershipId" = m."id"
FROM "OrganizationMember" m
WHERE m."userId" = s."userId"
  AND m."companyId" = (
      SELECT u."companyId"
      FROM "User" u
      WHERE u."id" = s."userId"
  );