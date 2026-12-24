import type { Route } from "next";
import Link from "next/link";
import type { useRouter } from "next/navigation";
import type { NextRequest } from "next/server";
import { route } from "nextjs-plus";
import { filters } from "../../../examples/todo-app/app/todos/filters";
import { routes } from "../../../examples/todo-app/app/routes";

declare const router: ReturnType<typeof useRouter>;
declare const props: PageProps<"/todos/[todoId]">;
const list = routes.todos.href({ status: "done", page: null });
const detail = routes.todo.href({ todoId: 123 }, { labels: ["home"] }) satisfies Route;
router.push(list);
router.push(detail);
<Link href={list} />;
<Link href={detail} />;
const values = await routes.todo.parseSearchParams(props);
const page: number = values.page;
routes.todos.href({ page });

// @ts-expect-error The page no longer exists.
route("/deleted");
// @ts-expect-error This matches a dynamic URL but isn't the page's parameter name.
route("/todos/[id]", { search: filters });
// @ts-expect-error Declare the page template, not a concrete URL.
route("/todos/123");
// @ts-expect-error Dynamic links require parameters.
routes.todo.href();
// @ts-expect-error Wrong parameter name.
routes.todo.href({ id: 1 });
// @ts-expect-error Dynamic redirects require current page params.
await routes.todo.parseSearchParams({ searchParams: props.searchParams });
// @ts-expect-error Only defined filters are writable.
routes.todo.href({ todoId: 1 }, { label: "home" });
// @ts-expect-error Only valid statuses are writable.
routes.todos.href({ status: "closed" });
// @ts-expect-error No search definition.
route("/todos").href({ page: 1 });
// @ts-expect-error No parser without a search definition.
void route("/todos").parseSearchParams;
// @ts-expect-error A type argument alone cannot install a search parser.
route<"/todos", typeof filters>("/todos");
// @ts-expect-error Opting out of generated paths still requires the search definition.
route<"/api/todos", typeof filters>("/api/todos", { typedRoutes: false });

declare const template: "/todos" | "/todos/[todoId]";
// @ts-expect-error The current template might require a todoId.
route(template).href();
// @ts-expect-error Search values alone cannot satisfy the dynamic template.
route(template, { search: filters }).href({ page: 2 });
// @ts-expect-error A correction might need the current todoId.
await route(template, { search: filters }).parseSearchParams({ searchParams: {} });

const files = route("/files/[...path]", { typedRoutes: false });
files.href({ path: ["one", 2] as const });
// @ts-expect-error A catch-all needs at least one segment.
files.href({ path: [] });
// @ts-expect-error A catch-all is an array.
files.href({ path: "one" });
const archive = route("/archive/[[...parts]]", { typedRoutes: false });
archive.href();
archive.href({});
archive.href({ parts: ["2026", "12"] });

declare const request: NextRequest;
declare const context: RouteContext<"/api/todos/[todoId]">;
declare const listContext: RouteContext<"/api/todos">;
const apiValues = await routes.todoApi.parseSearchParams(request, context);
await routes.todoApi.parseSearchParams(request, context, { onInvalid: "throw" });
await routes.todosApi.parseSearchParams(request, listContext, { onInvalid: "fallback" });
const apiPage: number = apiValues.page;
routes.todoApi.href({ todoId: "a/b" }, { page: apiPage });
routes.todosApi.href(apiValues);
// @ts-expect-error A deleted endpoint is no longer a valid template.
route("/api/deleted");
// @ts-expect-error A dynamic endpoint must use the generated parameter name.
route("/api/todos/[id]", { search: filters });
// @ts-expect-error A concrete ID is not a template.
route("/api/todos/42");
// @ts-expect-error Dynamic endpoint links require the right path parameter.
routes.todoApi.href({ id: 1 });
// @ts-expect-error Route Handlers require the context even when options are present.
await routes.todoApi.parseSearchParams(request, { onInvalid: "throw" });
// @ts-expect-error A static context has no todoId.
await routes.todoApi.parseSearchParams(request, listContext);
// @ts-expect-error Handler parameters must not pass through the page decoder.
await routes.todoApi.parseSearchParams({
  params: context.params,
  searchParams: request.nextUrl.searchParams,
});
// @ts-expect-error Pages take props, not a handler request and context.
await routes.todo.parseSearchParams(request, context);
// @ts-expect-error Only routes with a search definition have a parser.
void route("/api/todos").parseSearchParams;
// @ts-expect-error The generated RouteContext itself must still reject unknown paths.
declare const missing: RouteContext<"/api/missing">;
void missing;

const external = route("/other/[todoId]", { typedRoutes: false, search: filters });
await external.parseSearchParams(request, context);
await external.parseSearchParams(props);
