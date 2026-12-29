import { expectTypeOf } from "vitest";
import * as shared from "nextjs-plus";
import * as client from "nextjs-plus/client";
import * as server from "nextjs-plus/server";

export const filters = shared.defineSearchParams({ page: shared.param.number().default(1) });
expectTypeOf<client.InferSearchParams<typeof filters>>().toEqualTypeOf<{ page: number }>();
expectTypeOf<server.SearchParamsSource>().toEqualTypeOf<shared.SearchParamsSource>();

expectTypeOf(client.route).toEqualTypeOf(shared.route);
expectTypeOf(server.route).toEqualTypeOf(shared.route);
expectTypeOf(client.parseFormData).toEqualTypeOf(shared.parseFormData);
expectTypeOf(server.parseFormData).toEqualTypeOf(shared.parseFormData);

// Shared fields can be annotated without reaching into private types.
expectTypeOf(shared.param.string()).toEqualTypeOf<shared.ParamField<string>>();
expectTypeOf(shared.param.number().default(1)).toEqualTypeOf<client.ParamField<number, number>>();

// @ts-expect-error The former name of `param` is gone.
void shared.sp;
// @ts-expect-error Shared code must not access server helpers.
void shared.ok;
// @ts-expect-error Shared code must not access hooks.
void shared.useActionForm;
// @ts-expect-error Server helpers must not leak into the client entry.
void client.updateTags;
// @ts-expect-error Only server code can define a form action.
void client.defineFormAction;
// @ts-expect-error Client helpers must not leak into the server entry.
void server.withCallbacks;
