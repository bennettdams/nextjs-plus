"use server";

import { fail, ok, parseFormData, type ActionFailure, type ActionResult } from "nextjs-plus/server";
import { z } from "zod";
import { getWorkspace } from "../workspace/store";
import { refreshTodo } from "./refresh";
import { changeSchema } from "./todo-schema";

const changeWithAuthor = changeSchema.extend({ authorId: z.uuid() });

function unavailable(): ActionFailure {
  return fail.root("Todo unavailable.");
}

type ChangeResult = ActionResult<Pick<z.output<typeof changeSchema>, "intent">>;

export async function changeTodo(_previous: unknown, form: FormData): Promise<ChangeResult> {
  const workspace = await getWorkspace();
  if (!workspace) return fail.root("Open a workspace first.");
  if (!(form instanceof FormData)) return fail.root("Invalid submission.");

  const result = parseFormData(changeWithAuthor, form, { extra: { authorId: workspace.userId } });
  if (!result.success) return fail.fromSchema(result.error);

  const { todoId, authorId, intent } = result.data;
  const todo = workspace.todos.find((item) => item.id === todoId && item.authorId === authorId);
  if (!todo) return unavailable();

  if (intent === "complete") {
    todo.status = "done";
  } else {
    workspace.todos.splice(workspace.todos.indexOf(todo), 1);
  }
  refreshTodo(workspace.id, todo);
  return ok({ intent });
}
