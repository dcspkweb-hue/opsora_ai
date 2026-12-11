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
WHERE NOT EXISTS (
    SELECT 1
    FROM "OrganizationMember" m
    WHERE m."userId" = u."id"
      AND m."companyId" = u."companyId"
)
ON CONFLICT ("userId", "companyId") DO NOTHING;
