"use server";

import { randomUUID } from "node:crypto";
import { fail, ok } from "nextjs-plus/actions";
import { updateTags } from "nextjs-plus/cache";
import { parseFormData } from "nextjs-plus/form-data";
import { z } from "zod";
import { getWorkspace } from "../workspace/store";
import { tags, type Label } from "./tags";
import { changeSchema, todoFields, todoOptions, todoSchema } from "./todo-schema";

const changeWithAuthor = changeSchema.extend({ authorId: z.uuid() });

function refreshTodo(workspaceId: string, todo: { id: string; label: Label }, previous?: Label) {
  updateTags(
    tags.todo(workspaceId, todo.id),
    tags.list(workspaceId, todo.label),
    previous && previous !== todo.label && tags.list(workspaceId, previous),
  );
}

export async function changeTodo(_previous: unknown, form: FormData) {
  const workspace = await getWorkspace();
  if (!workspace) return fail.root("Open a workspace first.");
  if (!(form instanceof FormData)) return fail.root("Invalid submission.");

  const result = parseFormData(changeWithAuthor, form, { extra: { authorId: workspace.userId } });
  if (!result.success) return fail.fromSchema(result.error);

  const { todoId, authorId, intent } = result.data;
  const todo = workspace.todos.find((item) => item.id === todoId && item.authorId === authorId);
  if (!todo) return fail.root("Todo unavailable.");

  if (intent === "complete") {
    todo.status = "done";
  } else {
    workspace.todos.splice(workspace.todos.indexOf(todo), 1);
  }
  refreshTodo(workspace.id, todo);
  return ok({ intent });
}

const saveSchema = todoSchema.extend({ authorId: z.uuid() });

export async function createTodo(previous: unknown, form: FormData) {
  return saveTodo(null, previous, form);
}

export async function saveTodo(id: string | null, _previous: unknown, form: FormData) {
  if (!(form instanceof FormData)) return { ...fail.root("Invalid submission."), draft: undefined };

  // Native submissions need the original text to redisplay a rejected edit.
  function reject(error: ReturnType<typeof fail.root>) {
    const title = form.get(todoFields.title);
    const hours = form.get(todoFields.hours);
    const label = todoSchema.shape.label.safeParse(form.get(todoFields.label));
    return {
      ...error,
      draft: {
        title: typeof title === "string" ? title : "",
        label: label.data,
        hours: typeof hours === "string" ? hours : "",
      },
    };
  }

  const workspace = await getWorkspace();
  if (!workspace) return reject(fail.root("Open a workspace first."));
  const parsed = parseFormData(saveSchema, form, {
    ...todoOptions,
    extra: { authorId: workspace.userId },
  });
  if (!parsed.success) return reject(fail.fromSchema(parsed.error));

  const { title, label, authorId } = parsed.data;
  const todo = workspace.todos.find((item) => item.id === id && item.authorId === authorId);
  if (id !== null && !todo) return reject(fail.root("Todo unavailable."));
  if (
    workspace.todos.some(
      (item) => item.authorId === authorId && item !== todo && item.title === title,
    )
  ) {
    return reject(fail.fields({ title: ["This title is already in use."] }));
  }

  const previousLabel = todo?.label;
  const hours = parsed.data.hours ?? null;
  const saved = todo ?? {
    id: randomUUID(),
    authorId,
    title,
    label,
    hours,
    status: "open" as const,
  };
  if (todo) Object.assign(todo, { title, label, hours });
  else workspace.todos.push(saved);
  refreshTodo(workspace.id, saved, previousLabel);
  return ok({ id: saved.id, title, label, hours });
}
