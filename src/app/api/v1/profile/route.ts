import { getProfile, profileInput, updateProfile } from "@/modules/profile/service";
import { route } from "@/server/http";

/** GET /api/v1/profile — the signed-in user's own profile. */
export const GET = route(async ({ session }) => getProfile(session));

/** PATCH /api/v1/profile — update own name and phone. */
export const PATCH = route(async ({ req, session }) =>
  updateProfile(session, profileInput.parse(await req.json())),
);
