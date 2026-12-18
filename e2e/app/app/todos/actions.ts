"use server";

import { revalidatePath } from "next/cache";
import { fail, ok } from "nextjs-plus/actions";
import { parseFormData } from "nextjs-plus/form-data";
import { z } from "zod";
import { getWorkspace } from "../workspace/store";

const schema = z.object({
  todoId: z.uuid("Invalid todo ID."),
  authorId: z.uuid(),
  intent: z.enum(["complete", "delete"], "Choose Complete or Delete."),
});

export async function changeTodo(_previous: unknown, form: FormData) {
  const workspace = await getWorkspace();
  if (!workspace) return fail.root("Open a workspace first.");
  if (!(form instanceof FormData)) return fail.root("Invalid submission.");

  const result = parseFormData(schema, form, { extra: { authorId: workspace.userId } });
  if (!result.success) return fail.fromSchema(result.error);

  const { todoId, authorId, intent } = result.data;
  const todo = workspace.todos.find((item) => item.id === todoId && item.authorId === authorId);
  if (!todo) return fail.root("Todo unavailable.");

  if (intent === "complete") {
    todo.status = "done";
  } else {
    workspace.todos = workspace.todos.filter((item) => item !== todo);
  }
  revalidatePath("/todos");
  return ok({ intent });
}
