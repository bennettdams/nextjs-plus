import { defineSearchParams, param, route } from "nextjs-plus";

// The other helpers must work before the first `next typegen`.
const filters = defineSearchParams({ page: param.number().default(1) });
filters.parse({}).page.toFixed();

// @ts-expect-error Missing route types must not turn off the path check.
route("/todos");
route("/todos", { typedRoutes: false }).href();
