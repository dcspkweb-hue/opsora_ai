-- The AI now answers in every chat by default, also in chats from before the phone was linked.
ALTER TABLE "WhatsAppLink" ALTER COLUMN "historyAi" SET DEFAULT true;

-- The owner wants the AI to handle every chat: turn it on for linked phones and their imported chats.
-- Chats switched off follow the link again; a chat can still be switched off by hand in the Inbox.
UPDATE "WhatsAppLink" SET "historyAi" = true WHERE "historyAi" = false;
UPDATE "WaChat" SET "aiMode" = NULL WHERE "aiMode" = 'OFF';
