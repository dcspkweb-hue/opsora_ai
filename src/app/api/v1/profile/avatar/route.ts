import { AVATAR_MAX_BYTES, removeAvatar, uploadAvatar } from "@/modules/profile/service";
import { ApiError, route } from "@/server/http";

/** POST /api/v1/profile/avatar — multipart form with an `avatar` image file. */
export const POST = route(async ({ req, session }) => {
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > AVATAR_MAX_BYTES + 64 * 1024) {
    throw new ApiError(413, "The image must be 2 MB or smaller");
  }

  const form = await req.formData().catch(() => null);
  const file = form?.get("avatar");

  if (!(file instanceof File)) {
    throw new ApiError(400, "Please choose an image to upload");
  }

  return uploadAvatar(session, file);
});

/** DELETE /api/v1/profile/avatar — go back to initials. */
export const DELETE = route(async ({ session }) => removeAvatar(session));
