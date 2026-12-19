"use server";

import { fail, ok } from "nextjs-plus/actions";
import { parseFormData } from "nextjs-plus/form-data";
import { workspaceFields, workspaceSchema } from "./schema";
import { createWorkspace } from "./store";

export async function startWorkspace(_previous: unknown, form: FormData) {
  if (!(form instanceof FormData)) return { ...fail.root("Invalid submission."), name: "" };
  const result = parseFormData(workspaceSchema, form);
  if (!result.success) {
    // Only the name is safe to redisplay. Keep the original text, including spaces.
    const name = form.get(workspaceFields.name);
    return { ...fail.fromSchema(result.error), name: typeof name === "string" ? name : "" };
  }
  await createWorkspace(result.data.name);
  return ok(result.data);
}
