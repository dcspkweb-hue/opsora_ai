import { route } from "@/server/http";
import { getBoard, updateBoard, updateBoardInput } from "@/modules/tasks/service";

/** GET: the board with its cards and progress. PATCH: rename, change members or archive. */
export const GET = route<{ id: string }>(async ({ session, params }) => getBoard(session, params.id));

export const PATCH = route<{ id: string }>(async ({ req, session, params }) =>
  updateBoard(session, params.id, updateBoardInput.parse(await req.json())),
);
