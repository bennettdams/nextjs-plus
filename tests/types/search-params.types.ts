import { expectTypeOf } from "vitest";
import { defineSearchParams, sp, type InferSearchParams } from "nextjs-plus/search-params";
import { z } from "zod";

export const params = defineSearchParams({
  q: sp.string(z.string().min(1)),
  status: sp.string(z.enum(["open", "done"])),
  page: sp.number(z.number().int().positive()).default(1),
  overdue: sp.boolean(),
  due: sp.date(),
  labels: sp.list(z.enum(["work", "home"])),
});

type Filters = InferSearchParams<typeof params>;
const filters = await params.parse(Promise.resolve({ page: "3" }));
expectTypeOf(filters).toEqualTypeOf<Filters>();
expectTypeOf(filters.status).toEqualTypeOf<"open" | "done" | null>();
expectTypeOf(filters.page).toEqualTypeOf<number>();
expectTypeOf(filters.labels).toEqualTypeOf<readonly ("work" | "home")[] | null>();
expectTypeOf(params.parse({})).toEqualTypeOf<Filters>();
expectTypeOf(params.parse(new URLSearchParams())).toEqualTypeOf<Filters>();
expectTypeOf(params.parse(Promise.resolve({}))).toEqualTypeOf<Promise<Filters>>();
expectTypeOf(params.defaults.page).toEqualTypeOf<number>();
params.serialize({ page: null });
expectTypeOf(params.keys.q).toEqualTypeOf<"q">();
expectTypeOf(params.defaults).toExtend<Filters>();
params.serialize({
  status: filters.status,
  labels: ["work"],
  page: 1,
  overdue: true,
  due: new Date(),
});
params.serialize({ labels: ["work"] as const });

const pageNumber = z.number().int().positive().brand<"Page">();
const pagination = defineSearchParams({ page: sp.number(pageNumber) });
const branded: z.output<typeof pageNumber> | null = pagination.parse({}).page;
pagination.serialize({ page: branded });
// @ts-expect-error Raw numbers have not passed the branded page schema.
pagination.serialize({ page: 0 });

const sharedPage = z.coerce.number().int().positive();
const shared = defineSearchParams({
  page: sp.number(sharedPage).default(1),
  limit: sp.number(z.coerce.number().brand<"Limit">()).default(10),
  q: sp.string(z.coerce.string()),
  done: sp.boolean(z.coerce.boolean()),
  due: sp.date(z.coerce.date()),
});
expectTypeOf<z.input<typeof sharedPage>>().toBeUnknown();
expectTypeOf(shared.parse({}).page).toEqualTypeOf<number>();
expectTypeOf(shared.parse({}).limit).toEqualTypeOf<number & z.core.$brand<"Limit">>();
shared.serialize({ page: 2, limit: shared.defaults.limit });
// @ts-expect-error The URL helper requires a decoded numeric default.
sp.number(sharedPage).default("1");
// @ts-expect-error Writes still require numbers.
shared.serialize({ page: "2" });
// @ts-expect-error Writes still require the brand.
shared.serialize({ limit: 10 });
// @ts-expect-error This schema explicitly expects text instead of the decoded number.
sp.number(z.coerce.number<string>());
// @ts-expect-error An unknown input cannot make a boolean output numeric.
sp.number(z.coerce.boolean());

expectTypeOf<{ q: null }>().not.toExtend<Filters>();
// @ts-expect-error Only the declared literal choices are legal.
params.serialize({ status: "closed" });
// @ts-expect-error Item types are inferred from the list schema.
params.serialize({ labels: ["office"] });
// @ts-expect-error Unknown keys should fail at the call site.
params.serialize({ sort: "newest" });
// @ts-expect-error Fields cannot be cleared with undefined.
params.serialize({ page: undefined });
// @ts-expect-error Use null to clear a number.
params.serialize({ page: [] });
// @ts-expect-error Use null or an empty array to clear a list.
params.serialize({ labels: "" });
// @ts-expect-error Redirects require a route.
await params.parse({}, { onInvalid: "redirect" });
// @ts-expect-error Schemas must match their field.
sp.number(z.string());
const statusUnion = z.union([z.literal("open"), z.literal("done")]);
// @ts-expect-error Use z.enum for a fixed set of strings.
sp.string(statusUnion);
// @ts-expect-error List items follow the same restrictions as scalar fields.
sp.list(statusUnion);
// @ts-expect-error Transforms are unsupported even when the result is still a string.
sp.string(z.string().transform((text) => text + "!"));
// @ts-expect-error A pipe is not a direct list item schema.
sp.list(z.string().pipe(z.string()));
// @ts-expect-error Numeric unions cannot bypass the scalar schema check.
sp.number(z.union([z.literal(1), z.literal(2)]));
sp.number(z.literal(1)).default(1);
// @ts-expect-error A list requires an item schema.
sp.list();
// @ts-expect-error The definition is immutable.
params.keys.q = "q";
// @ts-expect-error Raw string values cannot be used as fields.
defineSearchParams({ q: "hello" });

const defaults = defineSearchParams({
  page: sp.number(pageNumber).default(1),
  status: sp.string(z.enum(["open", "done"])).default("open"),
  list: sp.list(z.enum(["a", "b"])).default(["a"]),
});
expectTypeOf(defaults.parse({}).page).toEqualTypeOf<z.output<typeof pageNumber>>();
expectTypeOf(defaults.parse({}).status).toEqualTypeOf<"open" | "done">();
expectTypeOf(defaults.parse({}).list).toEqualTypeOf<readonly ("a" | "b")[]>();
// @ts-expect-error A default must match the field's values.
sp.string(z.enum(["open", "done"])).default("all");
// @ts-expect-error Bare schemas don't define URL behavior.
defineSearchParams({ q: z.string() });
// @ts-expect-error The defaults are immutable.
params.defaults.page = 3;
// @ts-expect-error The old policy name is no longer supported.
await params.parse({}, { onInvalid: "null" });

const label = z.string().brand<"Label">();
const updateTodoSchema = z.object({ status: z.enum(["open", "done"]) });
const custom = defineSearchParams({
  status: sp.string(updateTodoSchema.shape.status).default("open"),
  labels: sp.list(label).default(["home"]),
  3: sp.boolean(),
});
expectTypeOf(custom.keys[3]).toEqualTypeOf<"3">();
expectTypeOf(custom.defaults.status).toEqualTypeOf<"open" | "done">();
expectTypeOf(custom.defaults.labels).toEqualTypeOf<readonly z.output<typeof label>[]>();
// @ts-expect-error Defaults must respect literal inputs for reused schemas, too.
sp.string(updateTodoSchema.shape.status).default("other");
// @ts-expect-error A number schema can restrict its input to a literal.
sp.number(z.literal(5)).default(7);
// @ts-expect-error Symbol keys have no representation in URLSearchParams.
defineSearchParams({ [Symbol("page")]: sp.number() });
