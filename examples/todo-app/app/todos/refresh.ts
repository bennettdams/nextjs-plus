import { updateTags, type CacheTag } from "nextjs-plus/server";
import { tags, type Label } from "./tags";

type Todo = { id: string; label: Label };

function affectedTags(workspaceId: string, todo: Todo, previous?: Label): CacheTag[] {
  const affected = [tags.todo(workspaceId, todo.id), tags.list(workspaceId, todo.label)];
  if (previous && previous !== todo.label) affected.push(tags.list(workspaceId, previous));
  return affected;
}

// Pass the previous label if an edit moved the todo to another list.
export function refreshTodo(workspaceId: string, todo: Todo, previous?: Label) {
  updateTags(...affectedTags(workspaceId, todo, previous));
}
