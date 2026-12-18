-- AlterTable
ALTER TABLE "Company" ADD COLUMN "featureFlags" JSONB NOT NULL DEFAULT '{}';

-- AlterTable
ALTER TABLE "User" ADD COLUMN "avatarUrl" TEXT,
ADD COLUMN "avatarPublicId" TEXT;
