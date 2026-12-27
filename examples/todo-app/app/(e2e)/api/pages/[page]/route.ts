import type { NextRequest } from "next/server";
import { e2eRoutes } from "../../../routes";

export async function GET(request: NextRequest, context: RouteContext<"/api/pages/[page]">) {
  const params = await e2eRoutes.pageApi.parseParams(request, context);
  return Response.json({ page: params.page, href: e2eRoutes.pageApi.href(params) });
}
