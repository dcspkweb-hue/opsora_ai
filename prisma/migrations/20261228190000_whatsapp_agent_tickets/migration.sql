-- AlterTable
ALTER TABLE "WhatsAppAssistant" ALTER COLUMN "handoverWords" SET DEFAULT 'refund, lawyer, manager';

-- CreateTable
CREATE TABLE "WaTicket" (
    "ticketId" TEXT NOT NULL,
    "chatId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WaTicket_pkey" PRIMARY KEY ("ticketId")
);

-- CreateIndex
CREATE INDEX "WaTicket_chatId_createdAt_idx" ON "WaTicket"("chatId", "createdAt");

-- AddForeignKey
ALTER TABLE "WaTicket" ADD CONSTRAINT "WaTicket_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WaTicket" ADD CONSTRAINT "WaTicket_chatId_fkey" FOREIGN KEY ("chatId") REFERENCES "WaChat"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Complaints now go to the AI, which opens a ticket, instead of straight to a person.
UPDATE "WhatsAppAssistant" SET "handoverWords" = 'refund, lawyer, manager' WHERE "handoverWords" = 'complaint, refund, lawyer, manager, urgent';
