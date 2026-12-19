import { defineCacheTags, tag } from "nextjs-plus/cache";
import type { labels } from "./filters";

export type Label = (typeof labels)[number];

export const tags = defineCacheTags({
  examples: tag(),
  list: tag((workspaceId: string, label: Label) => [workspaceId, label]),
  todo: tag((workspaceId: string, todoId: string) => [workspaceId, todoId]),
});
