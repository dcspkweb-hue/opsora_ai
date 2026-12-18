import { route } from "@/server/http";
import { createBoard, createBoardInput, listBoards } from "@/modules/tasks/service";

/** GET: boards this user can see. POST: create a board (managers and above). */
export const GET = route(async ({ session }) => listBoards(session));

export const POST = route(
  async ({ req, session }) => createBoard(session, createBoardInput.parse(await req.json())),
  { minRole: "MANAGER" },
);
