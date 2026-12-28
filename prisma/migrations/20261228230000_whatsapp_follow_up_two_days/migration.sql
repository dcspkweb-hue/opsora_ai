-- AlterTable
ALTER TABLE "WhatsAppLink" ALTER COLUMN "followUpHours" SET DEFAULT 48;


-- The owner wants two days without a reply before the AI follows up.
UPDATE "WhatsAppLink" SET "followUpHours" = 48 WHERE "followUpHours" = 24;
