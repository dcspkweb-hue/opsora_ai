import {
    createGoal,
    createGoalInput,
    listGoals,
} from "@/modules/pulse/goals";
import { route } from "@/server/http";

/** GET /api/v1/goals — role-scoped goals. */
export const GET = route(async ({ session }) => listGoals(session));

/** POST /api/v1/goals — create a goal. */
export const POST = route(async ({ req, session }) => {
    const input = createGoalInput.parse(await req.json());
    return createGoal(session, input);
});