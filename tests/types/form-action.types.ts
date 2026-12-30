import { expectTypeOf } from "vitest";
import { z } from "zod";
import { useActionForm, withCallbacks, type ActionForm } from "nextjs-plus/client";
import { fail, formFields, ok, type ActionFailure, type ActionResult } from "nextjs-plus";
import { defineFormAction } from "nextjs-plus/server";

const schema = z.object({
  id: z.string(),
  title: z.string().trim(),
  hours: z.number().transform(String),
  password: z.string(),
  $ACTION_1: z.string().optional(),
});

declare const mixedErrors: { title: string[] } | { titel: string[] };
declare const validErrors: { title: string[] } | { id: string[] };

export const rename = defineFormAction(
  schema,
  { locale: "de-DE", nativeNumbers: ["hours"] },
  ({ data, fail }) => {
    expectTypeOf(data).toEqualTypeOf<z.output<typeof schema>>();
    expectTypeOf(fail.root("Unavailable")).toEqualTypeOf<ActionFailure>();
    // @ts-expect-error The schema has no titel field.
    fail.fields({ titel: ["Taken"] });
    const errors = { title: ["Taken"], extra: ["Unexpected"] };
    // @ts-expect-error A variable cannot add unknown fields.
    fail.fields(errors);
    fail.fields(validErrors);
    // @ts-expect-error Check every possible set of messages.
    fail.fields(mixedErrors);
    // @ts-expect-error React metadata is reserved.
    fail.fields({ $ACTION_1: ["Missing"] });
    if (!data.title) return Promise.resolve(fail.fields({ title: ["Missing"] }, ["Try again"]));
    return Promise.resolve(ok({ id: data.id, title: data.title }));
  },
);
expectTypeOf(rename).parameters.toEqualTypeOf<[unknown, FormData]>();
// @ts-expect-error All submitted values belong in the schema.
defineFormAction(schema, (_context, id: string) => Promise.resolve(ok(id)));
// @ts-expect-error The action only accepts React's previous state and FormData.
void rename("42", null, new FormData());
const form = useActionForm(schema, rename, {
  nativeNumbers: ["hours"],
  onSuccess(data) {
    expectTypeOf(data).toEqualTypeOf<{ id: string; title: string }>();
  },
  onError(error) {
    expectTypeOf(error).toEqualTypeOf<ActionFailure>();
  },
});
expectTypeOf(form.result).toEqualTypeOf<Awaited<ReturnType<typeof rename>> | null>();
expectTypeOf(form.saved).toEqualTypeOf<{ id: string; title: string } | undefined>();
// @ts-expect-error A native number must be numeric before transforms.
defineFormAction(schema, { nativeNumbers: ["title"] }, () => Promise.resolve(ok(1)));
// @ts-expect-error The handler must return an action result.
defineFormAction(schema, {}, () => Promise.resolve("saved"));

export const renameWithoutOptions = defineFormAction(schema, ({ data, fail }) => {
  expectTypeOf(data).toEqualTypeOf<z.output<typeof schema>>();
  // @ts-expect-error Field names still come from the schema without options.
  fail.fields({ titel: ["Taken"] });
  if (!data.title) return Promise.resolve(fail.fields({ title: ["Missing"] }));
  return Promise.resolve(ok({ id: data.id, title: data.title }));
});
expectTypeOf<Parameters<typeof renameWithoutOptions>>().toEqualTypeOf<Parameters<typeof rename>>();
const simpleForm = useActionForm(schema, renameWithoutOptions);
expectTypeOf(simpleForm.saved).toEqualTypeOf<typeof form.saved>();
// A handler without asynchronous work can return its result directly.
export const direct = defineFormAction(schema, ({ data, fail }) =>
  data.title ? ok(data.title) : fail.fields({ title: ["Missing"] }),
);
expectTypeOf<Awaited<ReturnType<typeof direct>>>().toEqualTypeOf<
  { status: "success"; data: string } | ActionFailure
>();
export const sometimesAsync = defineFormAction(schema, ({ data, fail }) =>
  data.title ? Promise.resolve(ok(data.title)) : fail.root("Missing"),
);
expectTypeOf<ReturnType<typeof sometimesAsync>>().toEqualTypeOf<ReturnType<typeof direct>>();
// @ts-expect-error A direct result must be an action result too.
defineFormAction(schema, () => "saved");
// @ts-expect-error The handler must return an action result even without options.
defineFormAction(schema, () => Promise.resolve("saved"));
// @ts-expect-error Options alone cannot replace the handler.
defineFormAction(schema, {});

const titleSchema = z.object({ title: z.string() });
type User = { id: string; username: string };
declare function getUser(): Promise<User | ActionFailure>;
const guarded = defineFormAction(
  schema,
  { guard: getUser, nativeNumbers: ["hours"], locale: "de-DE" },
  ({ guard, data, fail }) => {
    expectTypeOf(guard).toEqualTypeOf<User>();
    expectTypeOf(data).toEqualTypeOf<z.output<typeof schema>>();
    // @ts-expect-error Guard data does not add fields to the schema.
    fail.fields({ username: ["Taken"] });
    return ok(guard.id);
  },
);
expectTypeOf(useActionForm(schema, guarded, { nativeNumbers: ["hours"] }).saved).toEqualTypeOf<
  string | undefined
>();
// @ts-expect-error The guard does not change the native number contract.
useActionForm(schema, guarded);
defineFormAction(titleSchema, { guard: () => ({ id: 1 }) }, ({ guard }) => {
  expectTypeOf(guard).toEqualTypeOf<{ id: number }>();
  return ok(guard.id);
});
defineFormAction(titleSchema, { guard: () => {} }, ({ guard }) => {
  expectTypeOf(guard).toEqualTypeOf<void>();
  return ok(null);
});
// @ts-expect-error A guard cannot rely on submitted data.
defineFormAction(titleSchema, { guard: (form: FormData) => form }, () => ok(1));
// @ts-expect-error Returning a boolean cannot deny access.
defineFormAction(titleSchema, { guard: () => false }, () => ok(1));
// @ts-expect-error An async guard cannot return a boolean either.
defineFormAction(titleSchema, { guard: () => Promise.resolve(false) }, () => ok(1));
declare const optionalGuard: { guard?: typeof getUser };
// @ts-expect-error A possibly absent guard cannot guarantee the handler a user.
defineFormAction(titleSchema, optionalGuard, ({ guard }) => ok(guard.id));
// @ts-expect-error The handler cannot assume a user without a guard.
defineFormAction(titleSchema, ({ guard }: { guard: User }) => ok(guard.id));
// @ts-expect-error A guard runs only on the server.
useActionForm(titleSchema, () => Promise.resolve(fail.root("Unavailable")), { guard: getUser });

const create = defineFormAction(titleSchema, ({ data }) => Promise.resolve(ok(data.title)));
const different = z.object({ name: z.string() });
useActionForm(titleSchema, create);
useActionForm(z.object({ title: z.string().min(1) }), create);
// @ts-expect-error The action expects title, not name.
useActionForm(different, create);
// @ts-expect-error Matching names do not make a number compatible with a string.
useActionForm(z.object({ title: z.number() }), create);
// @ts-expect-error An extra required client field changes the form.
useActionForm(titleSchema.extend({ list: z.string() }), create);
// @ts-expect-error Even optional client fields must be declared by the server.
useActionForm(titleSchema.extend({ list: z.string().optional() }), create);
// @ts-expect-error A required server field cannot be optional in the browser.
useActionForm(titleSchema.partial(), create);
// @ts-expect-error The server requires an ID.
useActionForm(schema.omit({ id: true }), rename);
// @ts-expect-error Both produce a string, but hours is parsed from a number on the server.
useActionForm(schema.extend({ hours: z.string() }), rename);
// @ts-expect-error Both accept a number, but the client leaves hours as a number.
useActionForm(schema.extend({ hours: z.number() }), renameWithoutOptions);

const serverSchema = titleSchema.extend({ authorId: z.string().optional() });
const edit = defineFormAction(serverSchema, ({ data }) => Promise.resolve(ok(data.title)));
const editor = useActionForm(titleSchema, edit);
expectTypeOf(editor.saved).toEqualTypeOf<string | undefined>();
// @ts-expect-error Extra optional server fields do not relax required fields.
useActionForm(different, edit);

const id = form.hiddenProps("id", "42");
expectTypeOf(id).toEqualTypeOf<{ name: "id"; type: "hidden"; value: string }>();
// @ts-expect-error The ID must be a string.
form.hiddenProps("id", 42);
form.hiddenProps("hours", 2);
// @ts-expect-error The transform runs after submission.
form.hiddenProps("hours", "2");
// @ts-expect-error Unknown field.
form.hiddenProps("missing", "42");
// @ts-expect-error React metadata is reserved.
form.hiddenProps("$ACTION_1", "42");

const hiddenSchema = z.object({
  intent: z.enum(["create", "edit"]),
  done: z.boolean(),
  start: z.date().optional(),
  file: z.file(),
  labels: z.array(z.string()),
});
const hidden = useActionForm(
  hiddenSchema,
  defineFormAction(hiddenSchema, () => Promise.resolve(ok(1))),
);
hidden.hiddenProps("intent", "edit");
hidden.hiddenProps("done", false);
hidden.hiddenProps("start", new Date());
// @ts-expect-error The value must match the enum.
hidden.hiddenProps("intent", "delete");
// @ts-expect-error A hidden control cannot submit a File.
hidden.hiddenProps("file", new File([], "file.txt"));
// @ts-expect-error A single control cannot submit an array.
hidden.hiddenProps("labels", ["home"]);

const coercedSchema = z.looseObject({
  0: z.coerce.number().optional(),
  price: z.coerce.number().transform(String),
  done: z.coerce.boolean(),
  start: z.coerce.date().nullable(),
  title: z.string(),
});
const coerced = useActionForm(
  coercedSchema,
  defineFormAction(coercedSchema, ({ fail }) => {
    // @ts-expect-error No field named "1".
    fail.fields({ 1: ["Invalid"] });
    return Promise.resolve(fail.fields({ 0: ["Invalid"] }));
  }),
);
coerced.hiddenProps("0", 1);
coerced.hiddenProps("price", 2.5);
coerced.hiddenProps("done", false);
coerced.hiddenProps("start", new Date());
coerced.hiddenProps("title", "Buy milk");
// @ts-expect-error The input must be numeric before the transform.
coerced.hiddenProps("price", "2.5");
// @ts-expect-error A loose object still has typed fields.
coerced.hiddenProps("title", 1);

useActionForm(titleSchema, withCallbacks(create, { onSuccess: (title) => title.trim() }));
// @ts-expect-error Callbacks must not turn off the schema check.
useActionForm(different, withCallbacks(create, {}));

const createForm = useActionForm(titleSchema, create);
expectTypeOf(createForm).toEqualTypeOf<ActionForm<typeof titleSchema, typeof create>>();

const nullableSchema = z.object({
  hours: z.number().nullable(),
  due: z.coerce.date().nullable().optional(),
  done: z.boolean().nullable().default(null),
  title: z.string().nullable(),
  start: z.date(),
});
const nullable = useActionForm(
  nullableSchema,
  defineFormAction(nullableSchema, () => Promise.resolve(ok(1))),
);
nullable.hiddenProps("hours", null);
nullable.hiddenProps("hours", 2);
nullable.hiddenProps("due", null);
nullable.hiddenProps("done", null);
nullable.hiddenProps("title", null);
nullable.hiddenProps("title", "Buy milk");
// @ts-expect-error The field is not nullable.
nullable.hiddenProps("start", null);

declare function getUserLocale(): Promise<string>;
const localized = { locale: getUserLocale };
const createLocalized = defineFormAction(titleSchema, localized, ({ data }) =>
  Promise.resolve(ok(data.title)),
);
defineFormAction(titleSchema, { locale: () => "de-DE" }, () => Promise.resolve(ok(1)));
// @ts-expect-error The function must return a locale.
defineFormAction(titleSchema, { locale: () => undefined }, () => Promise.resolve(ok(1)));
useActionForm(titleSchema, createLocalized, { locale: "de-DE" });
// @ts-expect-error The browser needs the locale itself, not a server function.
useActionForm(titleSchema, createLocalized, localized);

const sizeSchema = z.object({ width: z.number(), height: z.number(), title: z.string() });
const sizeFields = formFields(sizeSchema);
const sizeOptions = { nativeNumbers: [sizeFields.width, sizeFields.height] };
const constOptions = { nativeNumbers: ["height", "width"] } as const;
const resize = defineFormAction(sizeSchema, sizeOptions, ({ data }) => ok(data.width));
const resizeText = defineFormAction(sizeSchema, { locale: "de-DE" }, ({ data }) => ok(data.width));
useActionForm(sizeSchema, resize, sizeOptions);
useActionForm(sizeSchema, resize, constOptions);
useActionForm(sizeSchema, resizeText, { locale: "de-DE" });
useActionForm(sizeSchema, resizeText, { nativeNumbers: [] });
// @ts-expect-error The action reads both numbers in the native format.
useActionForm(sizeSchema, resize);
// @ts-expect-error The action also reads height in the native format.
useActionForm(sizeSchema, resize, { nativeNumbers: ["width"] });
// @ts-expect-error The action reads the numbers in the German format.
useActionForm(sizeSchema, resizeText, { locale: "de-DE", nativeNumbers: ["width"] });
// @ts-expect-error Callbacks must not turn off the check.
useActionForm(sizeSchema, withCallbacks(resize, {}));
declare const handwritten: (previous: unknown, form: FormData) => Promise<ActionResult<string>>;
useActionForm(sizeSchema, handwritten, sizeOptions);

const visit = z.object({
  place: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("existing"), id: z.number() }),
    z.object({ kind: z.literal("new"), name: z.string() }),
  ]),
  reviews: z.array(z.object({ rating: z.number() })),
});
// @ts-expect-error A discriminated union has no form decoder.
defineFormAction(visit.pick({ place: true }), () => ok("saved"));
// @ts-expect-error Repeated inputs cannot submit an array of objects.
defineFormAction(visit.pick({ reviews: true }), {}, () => ok("saved"));
// @ts-expect-error A handwritten action still uses the hook's form decoder.
useActionForm(visit, handwritten);

// Only the input to the transform needs a decoder.
const transformed = z.object({ place: z.string().transform((name) => ({ name })) });
const savePlace = defineFormAction(transformed, ({ data }) => ok(data.place));
expectTypeOf(useActionForm(transformed, savePlace).saved).toEqualTypeOf<
  { name: string } | undefined
>();
