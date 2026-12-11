import { route } from "@/server/http";
import { deleteCourseMaterial } from "@/modules/academy/service";

export const DELETE = route(
    async ({ params, session }) => {
        return deleteCourseMaterial(
            session,
            params.id,
            params.materialId,
        );
    },
    { minRole: "ADMIN" },
);