import { z } from "zod";
import { decodeFormData, type Options } from "./decode.js";

export { formFields } from "./decode.js";

export function parseFormData<S extends z.ZodObject>(
  schema: S,
  form: FormData,
  options: Options<NoInfer<S>> = {},
): z.ZodSafeParseResult<z.output<S>> {
  const { input, issues } = decodeFormData(schema, form, options);
  if (issues.length)
    return { success: false, error: new z.ZodError(issues) as z.ZodError<z.output<S>> };
  return schema.safeParse(input);
}
