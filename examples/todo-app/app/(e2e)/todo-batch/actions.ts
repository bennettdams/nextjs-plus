"use server";

import { ok } from "nextjs-plus";
import { defineFormAction } from "nextjs-plus/server";
import { batchSchema } from "./schema";

export const saveBatch = defineFormAction(batchSchema, ({ data, fail }) => {
  // Simulate a conflict with a title outside this batch.
  const index = data.todos.findIndex((todo) => todo.title === "Buy bread");
  if (index >= 0) return fail.at(["todos", index, "title"], "Title already taken.");
  return ok({ count: data.todos.length });
});
