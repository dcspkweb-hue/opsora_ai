import { z } from "zod";
import { db } from "@/server/db";
import { ApiError, route } from "@/server/http";

const requestDocSchema = z.object({
  kind: z.string().trim().min(2).max(80),
  expiresAt: z.string().optional().nullable(),
});

export const POST = route<{ id: string }>(
  async ({ req, session, params }) => {
    const body = requestDocSchema.parse(await req.json());

    const employee = await db.employee.findFirst({
      where: { id: params.id, companyId: session.companyId },
      select: { id: true },
    });

    if (!employee) {
      throw new ApiError(404, "Employee not found.");
    }

    return db.employeeDocument.create({
      data: {
        companyId: session.companyId,
        employeeId: employee.id,
        kind: body.kind,
        fileUrl: "",
        expiresAt: body.expiresAt ? new Date(body.expiresAt) : null,
      },
    });
  },
  { minRole: "MANAGER" },
);
