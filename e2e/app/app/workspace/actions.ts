"use server";

import { fail, ok } from "nextjs-plus/actions";
import { parseFormData } from "nextjs-plus/form-data";
import { z } from "zod";
import { createWorkspace } from "./store";

const schema = z.object({
  name: z.string().trim().min(3, "Use at least three characters.").max(60),
});

export async function startWorkspace(_previous: unknown, form: FormData) {
  if (!(form instanceof FormData)) return { result: fail.root("Invalid submission.") };
  const result = parseFormData(schema, form);
  if (!result.success) {
    // Only the name is safe to redisplay. Keep the original text, including spaces.
    const name = form.get("name");
    return { result: fail.fromSchema(result.error), name: typeof name === "string" ? name : "" };
  }
  await createWorkspace(result.data.name);
  return { result: ok(result.data) };
}
