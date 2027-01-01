import { expectTypeOf } from "vitest";
import { z } from "zod";
import { useActionForm, withCallbacks, type ActionForm } from "nextjs-plus/client";
import { fail, ok, type ActionFailure } from "nextjs-plus";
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

export const rename = defineFormAction(schema, {}, ({ data, fail }) => {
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
});
expectTypeOf(rename).parameters.toEqualTypeOf<[z.input<typeof schema>]>();
// @ts-expect-error All submitted values belong in the schema.
defineFormAction(schema, (_context, id: string) => Promise.resolve(ok(id)));
// @ts-expect-error An object action takes one argument.
void rename("42", null, new FormData());
declare const initialValues: z.input<typeof schema>;
const form = useActionForm(schema, rename, {
  initialValues,
  onSuccess(data) {
    expectTypeOf(data).toEqualTypeOf<{ id: string; title: string }>();
  },
  onError(error) {
    expectTypeOf(error).toEqualTypeOf<ActionFailure>();
  },
});
expectTypeOf(form.result).toEqualTypeOf<Awaited<ReturnType<typeof rename>> | null>();
expectTypeOf(form.saved).toEqualTypeOf<{ id: string; title: string } | undefined>();
// @ts-expect-error Number decoding belongs to the standalone parser.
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
const simpleForm = useActionForm(schema, renameWithoutOptions, { initialValues });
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
const guarded = defineFormAction(schema, { guard: getUser }, ({ guard, data, fail }) => {
  expectTypeOf(guard).toEqualTypeOf<User>();
  expectTypeOf(data).toEqualTypeOf<z.output<typeof schema>>();
  // @ts-expect-error Guard data does not add fields to the schema.
  fail.fields({ username: ["Taken"] });
  return ok(guard.id);
});
expectTypeOf(useActionForm(schema, guarded, { initialValues }).saved).toEqualTypeOf<
  string | undefined
>();
// @ts-expect-error The guard does not provide draft values.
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
useActionForm(titleSchema, () => Promise.resolve(fail.root("Unavailable")), {
  initialValues,
  // @ts-expect-error A guard runs only on the server.
  guard: getUser,
});

const create = defineFormAction(titleSchema, ({ data }) => Promise.resolve(ok(data.title)));
const different = z.object({ name: z.string() });
const options = { initialValues: { title: "" } };
useActionForm(titleSchema, create, options);
// @ts-expect-error A flat schema has no arrays to identify by row.
useActionForm(titleSchema, create, { ...options, rowKey: { title: () => 1 } });
useActionForm(z.object({ title: z.string().min(1) }), create, options);
// @ts-expect-error The action expects title, not name.
useActionForm(different, create, { initialValues: { name: "" } });
// @ts-expect-error An extra required client field changes the form.
useActionForm(titleSchema.extend({ list: z.string() }), create, {
  initialValues: { title: "", list: "" },
});
// @ts-expect-error Even optional client fields must be declared by the server.
useActionForm(titleSchema.extend({ list: z.string().optional() }), create, options);
// @ts-expect-error A required server field cannot be optional in the browser.
useActionForm(titleSchema.partial(), create, options);
// @ts-expect-error The server requires an ID.
useActionForm(schema.omit({ id: true }), rename, { initialValues });
// @ts-expect-error Both produce a string, but hours is parsed from a number on the server.
useActionForm(schema.extend({ hours: z.string() }), rename, {
  initialValues: { ...initialValues, hours: "" },
});
// @ts-expect-error Both accept a number, but the client leaves hours as a number.
useActionForm(schema.extend({ hours: z.number() }), renameWithoutOptions, { initialValues });

const serverSchema = titleSchema.extend({ authorId: z.string().optional() });
const edit = defineFormAction(serverSchema, ({ data }) => Promise.resolve(ok(data.title)));
const editor = useActionForm(titleSchema, edit, options);
expectTypeOf(editor.saved).toEqualTypeOf<string | undefined>();
useActionForm(titleSchema, withCallbacks(create, { onSuccess: (title) => title.trim() }), options);
// @ts-expect-error Callbacks must not turn off the schema check.
useActionForm(schema.extend({ hours: z.number() }), withCallbacks(rename, {}), { initialValues });
const createForm = useActionForm(titleSchema, create, options);
expectTypeOf(createForm).toEqualTypeOf<ActionForm<typeof titleSchema, typeof create>>();

const transformed = titleSchema.transform(({ title }) => ({ length: title.length }));
// @ts-expect-error Arrays belong in the draft, not at the root.
defineFormAction(z.array(titleSchema), () => ok(1));
// @ts-expect-error A date cannot serve as a draft.
defineFormAction(z.date(), () => ok(1));
const measure = defineFormAction(transformed, ({ data, fail }) =>
  data.length ? ok(data.length) : fail.at(["title"], "Missing"),
);
expectTypeOf(useActionForm(transformed, measure, options).saved).toEqualTypeOf<
  number | undefined
>();
// @ts-expect-error The input matches but the output differs.
useActionForm(titleSchema, measure, options);

const batchSchema = z.object({
  todos: z.array(
    z.object({
      id: z.string(),
      details: z.discriminatedUnion("kind", [
        z.object({ kind: z.literal("new"), title: z.string() }),
        z.object({ kind: z.literal("existing"), version: z.number() }),
      ]),
      priority: z
        .number()
        .nullable()
        .transform((value) => value ?? 0),
    }),
  ),
});
const saveBatch = defineFormAction(batchSchema, ({ data, fail }) => {
  expectTypeOf(data.todos[0]!.priority).toEqualTypeOf<number>();
  // @ts-expect-error The nested field must exist on a union member.
  fail.at(["todos", 1, "details", "missing"], "Invalid");
  return fail.at(["todos", 0, "details", "title"], "Taken");
});
const batch = useActionForm(batchSchema, saveBatch, {
  initialValues: { todos: [] },
  rowKey: { todos: (todo) => todo.id },
});
expectTypeOf(batch.values.todos[0]!.priority).toEqualTypeOf<number | null>();
batch.fieldError(["todos", 0, "details", "title"]);
batch.aria(["todos", 0, "details", "version"]);
// @ts-expect-error Array paths use numeric indexes.
batch.fieldError(["todos", "0", "priority"]);
// @ts-expect-error Text bindings cannot update an array.
batch.fieldProps("todos");
// @ts-expect-error An array cannot be set to a string.
batch.setValue("todos", "[]");

defineFormAction(z.looseObject({ title: z.string() }), ({ fail }) => {
  // @ts-expect-error Only declared fields can have errors, even in a loose object.
  fail.fields({ titel: ["Taken"] });
  return fail.fields({ title: ["Taken"] });
});
