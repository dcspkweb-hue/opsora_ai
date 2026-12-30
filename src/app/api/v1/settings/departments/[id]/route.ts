import { route } from "@/server/http";
import {
  deleteDepartment,
  departmentInput,
  updateDepartment,
} from "@/modules/settings/departments";

export const PATCH = route<{ id: string }>(
  async ({ req, params, session }) => {
    const parsed = departmentInput.parse(await req.json());
    return updateDepartment(session.companyId, session.userId, params.id, parsed);
  },
  { minRole: "ADMIN" },
);

export const DELETE = route<{ id: string }>(
  async ({ params, session }) => {
    return deleteDepartment(session.companyId, session.userId, params.id);
  },
  { minRole: "ADMIN" },
);
