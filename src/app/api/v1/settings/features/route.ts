import { z } from "zod";
import { features, isFeatureKey, resolveFeatureFlags } from "@/config/features";
import { hasRole } from "@/server/auth/session";
import { db } from "@/server/db";
import { ApiError, route } from "@/server/http";

/** GET /api/v1/settings/features — which modules are on for the active company. */
export const GET = route(async ({ session }) => ({
  features: session.features,
  canManage: hasRole(session, "ADMIN"),
  role: session.role,
}));

const input = z.object({
  key: z.string(),
  enabled: z.boolean(),
});

/** PATCH /api/v1/settings/features — owner/admin switches one module on or off. */
export const PATCH = route(
  async ({ req, session }) => {
    const { key, enabled } = input.parse(await req.json());

    if (!isFeatureKey(key)) {
      throw new ApiError(400, "Unknown feature");
    }

    return db.$transaction(async (tx) => {
      const company = await tx.company.findUnique({
        where: { id: session.companyId },
        select: { featureFlags: true },
      });

      if (!company) {
        throw new ApiError(404, "Company not found");
      }

      const before = resolveFeatureFlags(company.featureFlags);
      // Store only the switched-off modules; anything missing is on.
      const stored = Object.fromEntries(
        features
          .map((f) => [f.key, f.key === key ? enabled : before[f.key]] as const)
          .filter(([, on]) => !on),
      );

      await tx.company.update({
        where: { id: session.companyId },
        data: { featureFlags: stored },
      });

      await tx.auditLog.create({
        data: {
          companyId: session.companyId,
          userId: session.userId,
          action: enabled ? "feature.enable" : "feature.disable",
          entity: "Company",
          entityId: session.companyId,
          before: { [key]: before[key] },
          after: { [key]: enabled },
        },
      });

      return { features: resolveFeatureFlags(stored), canManage: true, role: session.role };
    });
  },
  { minRole: "ADMIN" },
);
