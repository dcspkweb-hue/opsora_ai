-- Before the AI keys were set, a technical failure handed chats over to a person and left a
-- "... needs you: the AI is not set up" note. Those chats stayed silent after the keys came.
-- Give them back to the AI and remove the notes.
DELETE FROM "WaMessage"
WHERE "author" = 'SYSTEM'
  AND ("body" LIKE '% needs you: the AI is not set up%'
    OR "body" LIKE '% needs you: the AI stopped working%'
    OR "body" LIKE '% needs you: the AI is busy at the moment%'
    OR "body" LIKE '% needs you: the AI took too long%');

UPDATE "WaChat" SET "handover" = NULL
WHERE "handover" LIKE 'the AI is not set up%'
   OR "handover" IN ('the AI stopped working', 'the AI is busy at the moment', 'the AI took too long');

-- Links made before the AI answered by itself by default: let it answer.
UPDATE "WhatsAppLink" SET "aiMode" = 'AUTO' WHERE "aiMode" = 'DRAFT';
