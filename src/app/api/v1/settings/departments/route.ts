import { route } from "@/server/http";
import {
  createDepartment,
  departmentInput,
  listDepartments,
} from "@/modules/settings/departments";

export const GET = route(async ({ session }) => {
  return listDepartments(session.companyId);
});

export const POST = route(
  async ({ req, session }) => {
    const parsed = departmentInput.parse(await req.json());
    return createDepartment(session.companyId, session.userId, parsed);
  },
  { minRole: "ADMIN" },
);
