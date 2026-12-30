import { expectTypeOf } from "vitest";
import { z } from "zod";
import type { ComponentProps } from "react";
import { ok, fail } from "nextjs-plus";
import { useActionForm } from "nextjs-plus/client";

const schema = z.object({
  title: z.string(),
  amount: z.number(),
  $ACTION_1: z.string().optional(),
});
export const saved = ok({ title: "Test", id: 1 });
export const failed = { ...fail.root("Cannot save"), draft: " Test " };
type Result = typeof saved | typeof failed;
declare function save(previous: Result | null, form: FormData): Promise<Result>;

const form = useActionForm(schema, save, {
  locale: "de-DE",
  nativeNumbers: ["amount"],
  onSuccess(data) {
    expectTypeOf(data).toEqualTypeOf<typeof saved.data>();
  },
  onError(error) {
    expectTypeOf(error).toEqualTypeOf<typeof failed>();
  },
  onReset(...args) {
    expectTypeOf(args).toEqualTypeOf<[]>();
  },
});
expectTypeOf(form.result).toEqualTypeOf<Result | null>();
expectTypeOf(form.saved).toEqualTypeOf<typeof saved.data | undefined>();
expectTypeOf(useActionForm(schema, () => Promise.resolve(failed)).saved).toEqualTypeOf<undefined>();
expectTypeOf(form.fields.title).toEqualTypeOf<"title">();
expectTypeOf(form.fieldError("title")).toEqualTypeOf<string | undefined>();
expectTypeOf(form.fieldErrors("amount")).toEqualTypeOf<string[]>();
expectTypeOf(form.props).toExtend<ComponentProps<"form">>();
expectTypeOf(form.fieldProps("title")).toExtend<ComponentProps<"input">>();
// @ts-expect-error Unknown field.
form.fieldProps("missing");
// @ts-expect-error Framework metadata cannot name a field.
form.fieldError("$ACTION_1");
// @ts-expect-error Only numeric fields use the native number format.
useActionForm(schema, save, { nativeNumbers: ["title"] });
// @ts-expect-error Only the server can supply trusted values.
useActionForm(schema, save, { extra: { title: "unsafe" } });
const serverOptions = { locale: "de-DE", extra: { title: "unsafe" } };
// @ts-expect-error Reusing a server options variable must also reject extra.
useActionForm(schema, save, serverOptions);
// @ts-expect-error Callback annotations cannot change the inferred data.
useActionForm(schema, save, { onSuccess: (data: { id: string }) => data.id });
// @ts-expect-error The payload must be FormData.
useActionForm(schema, (_previous: unknown, title: string) => Promise.resolve(ok(title)));
// @ts-expect-error Expected an action result.
useActionForm(schema, () => Promise.resolve("saved"));
