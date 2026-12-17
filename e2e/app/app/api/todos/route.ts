import type { NextRequest } from "next/server";
import { routes } from "../../todos/routes";

export async function GET(request: NextRequest, context: RouteContext<"/api/todos">) {
  const values = await routes.todosApi.parseSearchParams(request, context);
  return Response.json(values);
}
