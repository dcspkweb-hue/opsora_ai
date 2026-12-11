import { route } from "@/server/http";
import { getCourseMaterialDownloadUrl } from "@/modules/academy/service";

export const GET = route(async ({ params, session }) => {
    const url = await getCourseMaterialDownloadUrl(
        session,
        params.id,
        params.materialId,
    );

    return Response.redirect(url, 302);
});