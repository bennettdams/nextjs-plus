import type { NextRequest } from "next/server";
import { routes } from "../../../routes";

export async function GET(request: NextRequest, context: RouteContext<"/api/todos/[todoId]">) {
  const { todoId } = await routes.todoApi.parseParams(request, context);
  const filters = await routes.todoApi.parseSearchParams(request, context);
  return Response.json({ todoId, filters });
}
