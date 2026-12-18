-- Task boards: columns become To-do → Working → Completed → Revision, and a card can
-- have several members. Existing data is carried over:
--   BACKLOG → TODO, REVIEW → REVISION, and each card's assignee becomes its first member.

-- 1. Card members (filled from the old single assignee before that column goes).
CREATE TABLE "TaskCardMember" (
    "id" TEXT NOT NULL,
    "cardId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TaskCardMember_pkey" PRIMARY KEY ("id")
);

INSERT INTO "TaskCardMember" ("id", "cardId", "userId", "addedAt")
SELECT 'tcm_' || md5("id" || "assigneeId"), "id", "assigneeId", CURRENT_TIMESTAMP
FROM "TaskCard"
WHERE "assigneeId" IS NOT NULL;

CREATE INDEX "TaskCardMember_userId_idx" ON "TaskCardMember"("userId");
CREATE UNIQUE INDEX "TaskCardMember_cardId_userId_key" ON "TaskCardMember"("cardId", "userId");
ALTER TABLE "TaskCardMember" ADD CONSTRAINT "TaskCardMember_cardId_fkey" FOREIGN KEY ("cardId") REFERENCES "TaskCard"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TaskCardMember" ADD CONSTRAINT "TaskCardMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 2. Drop the old single-assignee column.
ALTER TABLE "TaskCard" DROP CONSTRAINT "TaskCard_assigneeId_fkey";
DROP INDEX "TaskCard_companyId_assigneeId_status_idx";
ALTER TABLE "TaskCard" DROP COLUMN "assigneeId";
CREATE INDEX "TaskCard_companyId_status_idx" ON "TaskCard"("companyId", "status");

-- 3. New column set, mapping old values.
CREATE TYPE "TaskStatus_new" AS ENUM ('TODO', 'IN_PROGRESS', 'DONE', 'REVISION');
ALTER TABLE "TaskCard" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "TaskCard" ALTER COLUMN "status" TYPE "TaskStatus_new" USING (
  CASE "status"::text
    WHEN 'BACKLOG' THEN 'TODO'
    WHEN 'REVIEW' THEN 'REVISION'
    ELSE "status"::text
  END
)::"TaskStatus_new";
ALTER TYPE "TaskStatus" RENAME TO "TaskStatus_old";
ALTER TYPE "TaskStatus_new" RENAME TO "TaskStatus";
DROP TYPE "TaskStatus_old";
ALTER TABLE "TaskCard" ALTER COLUMN "status" SET DEFAULT 'TODO';
