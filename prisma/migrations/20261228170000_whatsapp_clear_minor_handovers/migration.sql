-- The AI handed plain questions ("info request", "general inquiry") to a person. It keeps those now:
-- give such chats back to the AI and remove their "needs you" notes. Serious reasons stay handed over.
DELETE FROM "WaMessage" m
USING "WaChat" c
WHERE m."chatId" = c."id" AND m."author" = 'SYSTEM'
  AND c."handover" ~* '(general|info|inquir|enquir|question|greet|hello|help|request|unclear|clarif)'
  AND c."handover" !~* '(complain|refund|pay|money|salary|legal|lawyer|negotiat|emergenc|urgent|person|human|manager|owner|staff|call|angry|threat|stop|__replied__)'
  AND m."body" LIKE '% needs you: ' || c."handover";

UPDATE "WaChat" SET "handover" = NULL
WHERE "handover" ~* '(general|info|inquir|enquir|question|greet|hello|help|request|unclear|clarif)'
  AND "handover" !~* '(complain|refund|pay|money|salary|legal|lawyer|negotiat|emergenc|urgent|person|human|manager|owner|staff|call|angry|threat|stop|__replied__)';
