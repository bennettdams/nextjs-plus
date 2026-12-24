import { route } from "nextjs-plus";

// Next omits RouteContext until the app has its first route.ts file.
type ParamMap = { "/todos/[todoId]": { todoId: string } };
declare global {
  interface PageProps<AppRoute extends keyof ParamMap> {
    params: Promise<ParamMap[AppRoute]>;
    searchParams: Promise<Record<string, string | string[] | undefined>>;
  }
}

route("/todos/[todoId]").href({ todoId: 42 });
// @ts-expect-error Missing RouteContext must not allow arbitrary templates.
route("/api/todos");
// @ts-expect-error A page-only app still checks parameter names.
route("/todos/[id]");
