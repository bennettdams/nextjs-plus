import { expectTypeOf } from "vitest";
import { z } from "zod";
import type { ComponentProps } from "react";
import { ok, fail } from "nextjs-plus";
import { useActionForm, type ActionForm } from "nextjs-plus/client";

const schema = z.object({
  title: z.string(),
  amount: z.number(),
  done: z.boolean(),
  tags: z.array(z.string()),
  $ACTION_1: z.string().optional(),
});
const initialValues = { title: "", amount: 0, done: false, tags: ["home"] };
export const saved = ok({ title: "Test", id: 1 });
export const failed = { ...fail.root("Cannot save"), draft: " Test " };
type Result = typeof saved | typeof failed;
declare function save(draft: z.input<typeof schema>): Promise<Result>;

const form = useActionForm(schema, save, {
  initialValues,
  onSuccess(data, form) {
    expectTypeOf(data).toEqualTypeOf<typeof saved.data>();
    form.reset();
    form.reset({ ...initialValues, title: data.title });
    // @ts-expect-error Reset needs a complete draft.
    form.reset({ title: data.title });
  },
  onError(error) {
    expectTypeOf(error).toEqualTypeOf<typeof failed>();
  },
  onReset(...args) {
    expectTypeOf(args).toEqualTypeOf<[]>();
  },
});
expectTypeOf(form).toEqualTypeOf<ActionForm<typeof schema, typeof save>>();
expectTypeOf(form.result).toEqualTypeOf<Result | null>();
expectTypeOf(form.saved).toEqualTypeOf<typeof saved.data | undefined>();
expectTypeOf(
  useActionForm(schema, () => Promise.resolve(failed), { initialValues }).saved,
).toEqualTypeOf<undefined>();
expectTypeOf(form.values).toEqualTypeOf<z.input<typeof schema>>();
expectTypeOf(form.fieldError("title")).toEqualTypeOf<string | undefined>();
expectTypeOf(form.fieldErrors("amount")).toEqualTypeOf<string[]>();
expectTypeOf(form.props).toExtend<ComponentProps<"form">>();
expectTypeOf(form.fieldProps("title")).toExtend<ComponentProps<"input">>();
expectTypeOf(form.fieldProps("title")).toExtend<ComponentProps<"textarea">>();
form.setValue("tags", (tags) => [...tags, "other"]);
form.setValue("done", false);
form.aria(["tags", 0]);
// @ts-expect-error A number needs a custom binding.
form.fieldProps("amount");
// @ts-expect-error The value must match the key.
form.setValue("amount", "1");
// @ts-expect-error Invalid updater.
form.setValue("done", () => 1);
// @ts-expect-error Unknown field.
form.fieldProps("missing");
// @ts-expect-error Framework metadata cannot name a field.
form.fieldError("$ACTION_1");
// @ts-expect-error Draft values are required.
useActionForm(schema, save);
// @ts-expect-error Missing required fields.
useActionForm(schema, save, { initialValues: { title: "" } });
// @ts-expect-error No form decoder options.
useActionForm(schema, save, { initialValues, nativeNumbers: ["amount"] });
// @ts-expect-error No compatibility mode.
useActionForm(schema, save, { initialValues, permalink: "/edit" });
declare function legacy(previous: unknown, form: FormData): Promise<ReturnType<typeof ok<number>>>;
// @ts-expect-error Old two-argument actions cannot be used with the hook.
useActionForm(schema, legacy, {
  initialValues,
});
// @ts-expect-error Wrong success data.
useActionForm(schema, save, { initialValues, onSuccess: (data: { id: string }) => data.id });
// @ts-expect-error Expected an action result.
useActionForm(schema, () => Promise.resolve("saved"), { initialValues });
// @ts-expect-error Invalid row key.
useActionForm(schema, save, { initialValues, rowKey: { title: () => 1 } });
// A callback body without braces must not make the form's type circular.
const created = useActionForm(schema, save, {
  initialValues,
  onSuccess: (_, form) => form.reset(),
});
expectTypeOf(created).toEqualTypeOf<typeof form>();
// The returned reset takes no values, so a click event cannot become the draft.
expectTypeOf(form.reset).toEqualTypeOf<() => void>();

// fieldProps binds the draft input even when the schema converts blank text to null.
const notes = useActionForm(
  z.object({
    note: z.string().transform((text) => text || null),
    optional: z.string().optional(),
    nullable: z.string().nullable(),
  }),
  () => Promise.resolve(saved),
  { initialValues: { note: "", nullable: null } },
);
expectTypeOf(notes.fieldProps("note").value).toEqualTypeOf<string>();
// @ts-expect-error The app chooses how to clear optional text.
notes.fieldProps("optional");
// @ts-expect-error The app chooses how to clear nullable text.
notes.fieldProps("nullable");
notes.setValue("optional", undefined);
notes.setValue("nullable", null);

const optionalList = z.object({
  tags: z.array(z.string()).nullish(),
  placeholder: z.null(),
});
useActionForm(optionalList, () => Promise.resolve(saved), {
  initialValues: { placeholder: null },
  rowKey: { tags: (tag) => tag.toUpperCase() },
});
useActionForm(optionalList, () => Promise.resolve(saved), {
  initialValues: { placeholder: null },
  // @ts-expect-error A field that can only be null has no rows.
  rowKey: { placeholder: () => 1 },
});

const place = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("existing"), id: z.string() }),
  z.object({ kind: z.literal("new"), name: z.string() }),
]);
const nested = useActionForm(z.object({ place }), () => Promise.resolve(saved), {
  initialValues: { place: { kind: "existing", id: "42" } },
});
nested.setValue("place", { kind: "new", name: "Home" });
nested.aria(["place", "name"]);
nested.fieldError(["place", "id"]);
// @ts-expect-error Replace the whole variant, including its required name.
nested.setValue("place", { kind: "new" });

const variant = useActionForm(place, () => Promise.resolve(saved), {
  initialValues: { kind: "new", name: "Home" },
});
variant.fieldError(["name"]);
// @ts-expect-error A root binding must be valid in every variant.
variant.fieldProps("name");

// Keys that a loose object or catchall accepts must not hide the declared fields.
const open = { title: z.string(), tags: z.array(z.string()) };
const loose = useActionForm(z.looseObject(open), () => Promise.resolve(saved), {
  initialValues: { title: "", tags: [] },
  rowKey: { tags: (tag) => tag },
});
loose.fieldProps("title");
loose.setValue("tags", (tags) => [...tags, "home"]);
// @ts-expect-error The value must match the declared field.
loose.setValue("title", 1);
// @ts-expect-error An undeclared key is not a field.
loose.setValue("titel", "");
const catchall = useActionForm(z.object(open).catchall(z.unknown()), () => Promise.resolve(saved), {
  initialValues: { title: "", tags: [] },
});
catchall.fieldProps("title");
// @ts-expect-error An undeclared key is not a field.
catchall.fieldError("titel");

// A record declares no keys, so any string can name an entry.
const record = useActionForm(
  z.object({ hours: z.record(z.string(), z.number()), notes: z.map(z.string(), z.string()) }),
  () => Promise.resolve(saved),
  { initialValues: { hours: {}, notes: new Map() } },
);
record.aria(["hours", "42"]);
record.aria("notes");
// @ts-expect-error A map has entries, not fields.
record.aria(["notes", "size"]);
