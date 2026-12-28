-- CreateEnum
CREATE TYPE "WaLinkStatus" AS ENUM ('OFF', 'WAITING', 'SCAN', 'CONNECTED', 'RECONNECTING', 'STOPPING');

-- CreateEnum
CREATE TYPE "WaAiMode" AS ENUM ('OFF', 'DRAFT', 'AUTO');

-- CreateEnum
CREATE TYPE "WaAnswerWhen" AS ENUM ('ALWAYS', 'AFTER_HOURS');

-- CreateEnum
CREATE TYPE "WaAuthor" AS ENUM ('CONTACT', 'PERSON', 'AI', 'SYSTEM');

-- CreateEnum
CREATE TYPE "WaDelivery" AS ENUM ('HELD', 'PENDING', 'SENDING', 'SENT', 'DELIVERED', 'READ', 'FAILED');

-- CreateEnum
CREATE TYPE "WaCallState" AS ENUM ('RINGING', 'TALKING', 'DONE');

-- CreateTable
CREATE TABLE "WhatsAppServer" (
    "id" INTEGER NOT NULL,
    "instance" TEXT NOT NULL,
    "seenAt" TIMESTAMP(3) NOT NULL,
    "ai" BOOLEAN NOT NULL DEFAULT false,
    "voice" BOOLEAN NOT NULL DEFAULT false,
    "calls" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "WhatsAppServer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WhatsAppAssistant" (
    "companyId" TEXT NOT NULL,
    "name" TEXT NOT NULL DEFAULT 'Ora',
    "about" TEXT NOT NULL DEFAULT '',
    "instructions" TEXT NOT NULL DEFAULT '',
    "handoverWords" TEXT NOT NULL DEFAULT 'complaint, refund, lawyer, manager, urgent',
    "answerWhen" "WaAnswerWhen" NOT NULL DEFAULT 'ALWAYS',
    "hoursFrom" TEXT NOT NULL DEFAULT '09:00',
    "hoursTo" TEXT NOT NULL DEFAULT '18:00',
    "voice" TEXT NOT NULL DEFAULT 'Calm female',
    "allowLiveCalls" BOOLEAN NOT NULL DEFAULT false,
    "maxCallMinutes" INTEGER NOT NULL DEFAULT 5,
    "teamAnswers" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WhatsAppAssistant_pkey" PRIMARY KEY ("companyId")
);

-- CreateTable
CREATE TABLE "WhatsAppLink" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "status" "WaLinkStatus" NOT NULL DEFAULT 'OFF',
    "qr" TEXT,
    "problem" TEXT NOT NULL DEFAULT '',
    "number" TEXT,
    "connectedAt" TIMESTAMP(3),
    "aiMode" "WaAiMode" NOT NULL DEFAULT 'DRAFT',
    "historyAi" BOOLEAN NOT NULL DEFAULT false,
    "voiceReplies" BOOLEAN NOT NULL DEFAULT true,
    "missedCallVoice" BOOLEAN NOT NULL DEFAULT true,
    "liveCalls" BOOLEAN NOT NULL DEFAULT false,
    "ringSeconds" INTEGER NOT NULL DEFAULT 20,
    "followUps" BOOLEAN NOT NULL DEFAULT false,
    "followUpHours" INTEGER NOT NULL DEFAULT 24,
    "maxFollowUps" INTEGER NOT NULL DEFAULT 2,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WhatsAppLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WhatsAppKey" (
    "linkId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "value" BYTEA NOT NULL,

    CONSTRAINT "WhatsAppKey_pkey" PRIMARY KEY ("linkId","name")
);

-- CreateTable
CREATE TABLE "WaChat" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "linkId" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "name" TEXT NOT NULL DEFAULT '',
    "aiMode" "WaAiMode",
    "handover" TEXT,
    "draft" TEXT,
    "unread" INTEGER NOT NULL DEFAULT 0,
    "contactWrote" BOOLEAN NOT NULL DEFAULT false,
    "followUps" INTEGER NOT NULL DEFAULT 0,
    "lastFollowUpAt" TIMESTAMP(3),
    "noFollowUps" BOOLEAN NOT NULL DEFAULT false,
    "lastMessageAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WaChat_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WaMessage" (
    "id" TEXT NOT NULL,
    "chatId" TEXT NOT NULL,
    "waId" TEXT,
    "author" "WaAuthor" NOT NULL,
    "body" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "delivery" "WaDelivery",
    "voice" BYTEA,
    "voiceMime" TEXT,

    CONSTRAINT "WaMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WaCall" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "linkId" TEXT NOT NULL,
    "chatId" TEXT NOT NULL,
    "missed" BOOLEAN NOT NULL DEFAULT false,
    "byAi" BOOLEAN NOT NULL DEFAULT false,
    "state" "WaCallState" NOT NULL DEFAULT 'DONE',
    "seconds" INTEGER NOT NULL DEFAULT 0,
    "summary" TEXT NOT NULL DEFAULT '',
    "transcript" JSONB NOT NULL DEFAULT '[]',
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WaCall_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WaEvent" (
    "id" TEXT NOT NULL,
    "linkId" TEXT NOT NULL,
    "chatId" TEXT,
    "kind" TEXT NOT NULL,
    "outcome" TEXT NOT NULL,
    "detail" TEXT NOT NULL DEFAULT '',
    "model" TEXT,
    "ms" INTEGER,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WaEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "WhatsAppLink_status_idx" ON "WhatsAppLink"("status");

-- CreateIndex
CREATE INDEX "WhatsAppLink_number_idx" ON "WhatsAppLink"("number");

-- CreateIndex
CREATE UNIQUE INDEX "WhatsAppLink_companyId_userId_key" ON "WhatsAppLink"("companyId", "userId");

-- CreateIndex
CREATE INDEX "WaChat_linkId_lastMessageAt_idx" ON "WaChat"("linkId", "lastMessageAt");

-- CreateIndex
CREATE UNIQUE INDEX "WaChat_linkId_number_phone_key" ON "WaChat"("linkId", "number", "phone");

-- CreateIndex
CREATE INDEX "WaMessage_chatId_at_idx" ON "WaMessage"("chatId", "at");

-- CreateIndex
CREATE INDEX "WaMessage_delivery_idx" ON "WaMessage"("delivery");

-- CreateIndex
CREATE UNIQUE INDEX "WaMessage_chatId_waId_key" ON "WaMessage"("chatId", "waId");

-- CreateIndex
CREATE INDEX "WaCall_linkId_at_idx" ON "WaCall"("linkId", "at");

-- CreateIndex
CREATE INDEX "WaEvent_linkId_at_idx" ON "WaEvent"("linkId", "at");

-- AddForeignKey
ALTER TABLE "WhatsAppAssistant" ADD CONSTRAINT "WhatsAppAssistant_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhatsAppLink" ADD CONSTRAINT "WhatsAppLink_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhatsAppLink" ADD CONSTRAINT "WhatsAppLink_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhatsAppKey" ADD CONSTRAINT "WhatsAppKey_linkId_fkey" FOREIGN KEY ("linkId") REFERENCES "WhatsAppLink"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WaChat" ADD CONSTRAINT "WaChat_linkId_fkey" FOREIGN KEY ("linkId") REFERENCES "WhatsAppLink"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WaMessage" ADD CONSTRAINT "WaMessage_chatId_fkey" FOREIGN KEY ("chatId") REFERENCES "WaChat"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WaCall" ADD CONSTRAINT "WaCall_linkId_fkey" FOREIGN KEY ("linkId") REFERENCES "WhatsAppLink"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WaCall" ADD CONSTRAINT "WaCall_chatId_fkey" FOREIGN KEY ("chatId") REFERENCES "WaChat"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WaEvent" ADD CONSTRAINT "WaEvent_linkId_fkey" FOREIGN KEY ("linkId") REFERENCES "WhatsAppLink"("id") ON DELETE CASCADE ON UPDATE CASCADE;

