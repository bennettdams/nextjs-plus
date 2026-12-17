import type { NextRequest } from "next/server";
import { routes } from "../../../todos/routes";

export async function GET(request: NextRequest, context: RouteContext<"/api/todos/[todoId]">) {
  const filters = await routes.todoApi.parseSearchParams(request, context);
  const { todoId } = await context.params;
  return Response.json({ todoId, filters });
}
