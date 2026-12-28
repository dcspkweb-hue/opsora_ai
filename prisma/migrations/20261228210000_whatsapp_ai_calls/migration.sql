-- AlterEnum
ALTER TYPE "WaCallState" ADD VALUE 'QUEUED';

-- AlterTable
ALTER TABLE "WhatsAppAssistant" ALTER COLUMN "allowLiveCalls" SET DEFAULT true;

-- AlterTable
ALTER TABLE "WhatsAppLink" ADD COLUMN     "callFollowUps" BOOLEAN NOT NULL DEFAULT true,
ALTER COLUMN "liveCalls" SET DEFAULT true,
ALTER COLUMN "followUps" SET DEFAULT true;

-- AlterTable
ALTER TABLE "WaCall" ADD COLUMN     "dueAt" TIMESTAMP(3),
ADD COLUMN     "fallback" TEXT,
ADD COLUMN     "outgoing" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "purpose" TEXT NOT NULL DEFAULT '';

-- CreateIndex
CREATE INDEX "WaCall_state_dueAt_idx" ON "WaCall"("state", "dueAt");


-- The owner wants the AI to take calls, call back and follow up: switch it on for existing phones.
UPDATE "WhatsAppAssistant" SET "allowLiveCalls" = true WHERE "allowLiveCalls" = false;
UPDATE "WhatsAppLink" SET "liveCalls" = true, "followUps" = true WHERE "liveCalls" = false OR "followUps" = false;
