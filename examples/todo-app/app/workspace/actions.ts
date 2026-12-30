"use server";

import { ok } from "nextjs-plus";
import { defineFormAction } from "nextjs-plus/server";
import { workspaceSchema } from "./schema";
import { createWorkspace } from "./store";

export const startWorkspace = defineFormAction(workspaceSchema, async ({ data }) => {
  await createWorkspace(data.name);
  return ok(data);
});
