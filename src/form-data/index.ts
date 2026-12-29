import { z } from "zod";
import { decodeFormData, type Options } from "./decode.js";

export { formFields } from "./decode.js";

export function parseFormData<S extends z.ZodObject>(
  schema: S,
  form: FormData,
  options: Options<NoInfer<S>> = {},
): z.ZodSafeParseResult<z.output<S>> {
  const { input, issues, decodedShape } = decodeFormData(schema, form, options);
  if (!issues.length) return schema.safeParse(input);

  // Object refinements could compare a default that replaced a malformed value.
  // Check only the decoded fields. A plain object still reports missing ones.
  const other = z.object(decodedShape).safeParse(input).error?.issues ?? [];
  const names = Object.keys(schema.shape);
  const position = ({ path }: z.core.$ZodIssue) => names.indexOf(String(path[0]));
  const sorted = [...other, ...issues].sort((a, b) => position(a) - position(b));
  return { success: false, error: new z.ZodError(sorted) as z.ZodError<z.output<S>> };
}
