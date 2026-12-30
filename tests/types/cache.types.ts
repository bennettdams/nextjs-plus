import {
  type CacheTag,
  cacheTags,
  defineCacheTags,
  guarded,
  revalidateTags,
  tag,
  updateTags,
} from "nextjs-plus/server";

type WorkspaceId = string & { readonly workspace: true };
declare const workspaceId: WorkspaceId;
declare const todoId: string | null;

export const tags = defineCacheTags({
  examples: tag(),
  todos: tag((id: WorkspaceId) => id),
  todo: tag((id: WorkspaceId, todoId: string) => [id, todoId]),
  list: tag((id: number, label: "home" | "work") => [id, label] as const),
});

export function listTags(id: WorkspaceId): CacheTag[] {
  return [tags.examples, tags.todos(id)];
}
// @ts-expect-error Only tag definitions produce CacheTag values.
export const raw: CacheTag = "examples";
export const example = tags.examples;
export const todo = tags.todo(workspaceId, "1");
cacheTags(example, tags.todos(workspaceId), todoId && tags.todo(workspaceId, todoId));
updateTags(todo, false, undefined, null, "", 0);
revalidateTags({ profile: "max" }, tags.list(1, "work"));
revalidateTags({ profile: { expire: 0 } }, todo);

declare const scoped: boolean;
const { feed } = defineCacheTags({
  feed: scoped ? tag((id: WorkspaceId) => id) : tag(),
});
// @ts-expect-error A conditional definition can still be a builder.
cacheTags(feed);
cacheTags(typeof feed === "function" ? feed(workspaceId) : feed);

// @ts-expect-error Raw tags must come from the definition.
cacheTags("todos:42");
// @ts-expect-error Updates also require branded tags.
updateTags("examples");
// @ts-expect-error A cache profile is required.
revalidateTags(todo);
// @ts-expect-error An empty object has no expiration.
revalidateTags({ profile: {} }, example);
// @ts-expect-error Pass a tag, not a builder.
cacheTags(tags.todos);
// @ts-expect-error Workspace IDs keep their brand.
tags.todos("1");
// @ts-expect-error A detail requires both arguments.
tags.todo(workspaceId);
// @ts-expect-error Label literals are preserved.
tags.list(1, "other");
// @ts-expect-error Empty arrays are not tag parts.
tag(() => []);
// @ts-expect-error A list of unknown length may be empty.
tag((parts: string[]) => parts);
// @ts-expect-error Tags are synchronous.
tag(() => Promise.resolve("id"));

declare function read(id: WorkspaceId, todo: number): Promise<{ title: string } | null>;
declare function check(id: WorkspaceId): Promise<void>;
export const readTodo = guarded(check, read);
export const result: Promise<{ title: string } | null> = readTodo(workspaceId, 42);
void guarded(() => {}, read)(workspaceId, 42);
// @ts-expect-error Guarding must not erase the second argument.
void readTodo(workspaceId);
// @ts-expect-error The guard cannot change the query's parameters.
guarded((id: number) => void id, read);
// @ts-expect-error A predicate cannot deny access by returning false.
guarded(() => false, read);
