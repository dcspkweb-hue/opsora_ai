import { route } from "@/server/http";
import { listAuditLogs } from "@/modules/settings/audit-logs";

export const GET = route(
    async ({ session }) => listAuditLogs(session.companyId),
    { minRole: "ADMIN" },
);