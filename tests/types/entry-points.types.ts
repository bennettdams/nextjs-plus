import { expectTypeOf } from "vitest";
import * as shared from "nextjs-plus";
import * as client from "nextjs-plus/client";
import * as server from "nextjs-plus/server";

export const filters = shared.defineSearchParams({ page: shared.param.number().default(1) });
expectTypeOf<shared.InferSearchParams<typeof filters>>().toEqualTypeOf<{ page: number }>();
declare const source: shared.SearchParamsSource;
filters.parse(source);

// Shared fields can be annotated without reaching into private types.
expectTypeOf(shared.param.string()).toEqualTypeOf<shared.ParamField<string>>();
expectTypeOf(shared.param.number().default(1)).toEqualTypeOf<shared.ParamField<number, number>>();

// Shared helpers and types have a single import path.
// @ts-expect-error Import ok from nextjs-plus.
void server.ok;
// @ts-expect-error Import route from nextjs-plus.
void client.route;
// @ts-expect-error Import ActionResult from nextjs-plus.
export type ServerResult = server.ActionResult;
// @ts-expect-error Import InferSearchParams from nextjs-plus.
export type ClientValues = client.InferSearchParams<typeof filters>;

// @ts-expect-error The former name of `param` is gone.
void shared.sp;
// @ts-expect-error Shared code must not access server helpers.
void shared.defineFormAction;
// @ts-expect-error Shared code must not access hooks.
void shared.useActionForm;
// @ts-expect-error Server helpers must not leak into the client entry.
void client.updateTags;
// @ts-expect-error Only server code can define a form action.
void client.defineFormAction;
// @ts-expect-error Client helpers must not leak into the server entry.
void server.withCallbacks;
