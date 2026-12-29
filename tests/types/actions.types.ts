import { expectTypeOf } from "vitest";
import { z } from "zod";
import { fail, ok, parseFormData, type ActionFailure, type ActionResult } from "nextjs-plus/server";

const schema = z.object({ id: z.string().brand<"TodoId">() });

export function complete(form: FormData) {
  const result = parseFormData(schema, form);
  if (!result.success) return fail.fromSchema(result.error);
  if (!result.data.id) return fail.fields({ id: ["Missing"] } as const, ["Cannot save"]);
  return ok(result.data);
}

declare const result: ReturnType<typeof complete>;
expectTypeOf(result).toEqualTypeOf<ActionResult<z.output<typeof schema>>>();
expectTypeOf(fail.root("Unavailable")).toEqualTypeOf<ActionFailure>();
expectTypeOf(result.status).toEqualTypeOf<"success" | "error">();
if (result.status === "success") {
  expectTypeOf(result.data).toEqualTypeOf<z.output<typeof schema>>();
  // @ts-expect-error A successful result has no errors.
  void result.issues;
} else {
  expectTypeOf(result.issues[0].message).toEqualTypeOf<string>();
  expectTypeOf(result.issues[0].path).toEqualTypeOf<readonly (string | number)[]>();
  // @ts-expect-error Errors have no payload.
  void result.data;
}
// @ts-expect-error Messages must be strings.
fail.root(new Error());
// @ts-expect-error Field messages must be arrays.
fail.fields({ id: "Missing" });
// @ts-expect-error Only Zod errors can be mapped.
fail.fromSchema(new Error());
