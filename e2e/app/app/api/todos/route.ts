import type { NextRequest } from "next/server";
import { revalidateTags } from "nextjs-plus/cache";
import { tags } from "../../todos/tags";
import { getWorkspace } from "../../workspace/store";
import { routes } from "../../routes";

export async function GET(request: NextRequest, context: RouteContext<"/api/todos">) {
  const values = await routes.todosApi.parseSearchParams(request, context);
  return Response.json(values);
}

export async function POST() {
  if (!(await getWorkspace())) return new Response(null, { status: 401 });
  revalidateTags({ profile: "max" }, tags.examples);
  return new Response(null, { status: 204 });
}
