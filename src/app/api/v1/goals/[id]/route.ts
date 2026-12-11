import { updateGoal, updateGoalInput } from "@/modules/pulse/goals";
import { route } from "@/server/http";

/** PATCH /api/v1/goals/:id — update a goal. */
export const PATCH = route<{ id: string }>(
    async ({ req, session, params }) => {
        const input = updateGoalInput.parse(await req.json());
        return updateGoal(session, params.id, input);
    },
);