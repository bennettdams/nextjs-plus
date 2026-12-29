"use server";

import { randomUUID } from "node:crypto";
import { defineFormAction, ok } from "nextjs-plus/server";
import type { z } from "zod";
import { getWorkspace } from "../workspace/store";
import { refreshTodo } from "./refresh";
import { editSchema, todoOptions, todoSchema } from "./todo-schema";

const duplicateTitle = "This title is already in use.";

export const createTodo = defineFormAction(todoSchema, todoOptions, async ({ data, fail }) => {
  const workspace = await getWorkspace();
  if (!workspace) return fail.root("Open a workspace first.");

  const saved = save(workspace, data);
  return saved ? ok(saved) : fail.fields({ title: [duplicateTitle] });
});

export const saveTodo = defineFormAction(editSchema, todoOptions, async ({ data, fail }) => {
  const workspace = await getWorkspace();
  if (!workspace) return fail.root("Open a workspace first.");

  const todo = workspace.todos.find(
    (item) => item.id === data.id && item.authorId === workspace.userId,
  );
  if (!todo) return fail.root("Todo unavailable.");

  const saved = save(workspace, data, todo);
  return saved ? ok(saved) : fail.fields({ title: [duplicateTitle] });
});

type Workspace = NonNullable<Awaited<ReturnType<typeof getWorkspace>>>;

// Create a todo or update the given one. Return nothing if the title is taken.
function save(
  workspace: Workspace,
  data: z.output<typeof todoSchema>,
  todo?: Workspace["todos"][number],
) {
  const authorId = workspace.userId;
  const { title, label } = data;
  if (
    workspace.todos.some(
      (item) => item.authorId === authorId && item !== todo && item.title === title,
    )
  ) {
    return;
  }

  const previousLabel = todo?.label;
  const hours = data.hours ?? null;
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
  return { id: saved.id, title, label, hours };
}
