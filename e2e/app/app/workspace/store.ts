import "server-only";
import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { cacheTags, gated } from "nextjs-plus/cache";
import { labels } from "../todos/filters";
import { tags, type Label } from "../todos/tags";

export const examples = [
  { title: "Buy milk", status: "open", label: "home" },
  { title: "Water the plants", status: "done", label: "work" },
] as const;

type Todo = {
  id: string;
  authorId: string;
  title: string;
  status: "open" | "done";
  label: Label;
  hours?: number | null;
};
type Workspace = { id: string; name: string; members: Set<string>; todos: Todo[] };
type Session = { workspaceId: string; userId: string };

// The single-process test server can load the pages in separate bundles.
// Share the fixture across requests, but give each browser a fresh copy.
const store = globalThis as typeof globalThis & {
  sessions?: Map<string, Session>;
  workspaces?: Map<string, Workspace>;
};
const sessions = (store.sessions ??= new Map<string, Session>());
const workspaces = (store.workspaces ??= new Map<string, Workspace>());

async function signIn(workspaceId: string, userId: string) {
  const session = randomUUID();
  sessions.set(session, { workspaceId, userId });
  setTimeout(() => sessions.delete(session), 3_600_000).unref();
  (await cookies()).set("session", session, { httpOnly: true, sameSite: "lax", maxAge: 3600 });
}

export async function createWorkspace(name: string) {
  const id = randomUUID();
  const userId = randomUUID();
  const todos = examples.map((todo) => ({ ...todo, id: randomUUID(), authorId: userId }));
  workspaces.set(id, { id, name, members: new Set([userId]), todos });
  setTimeout(() => workspaces.delete(id), 3_600_000).unref();
  await signIn(id, userId);
}

// A session identifies the viewer even after their workspace access is revoked.
export async function getSession() {
  const session = (await cookies()).get("session")?.value;
  return session ? sessions.get(session) : undefined;
}

export async function getWorkspace() {
  const session = await getSession();
  if (!session) return;
  const workspace = workspaces.get(session.workspaceId);
  if (!workspace?.members.has(session.userId)) return;
  return { ...workspace, userId: session.userId } as const;
}

// Give the browser a second identity in its own fixture, without accepting IDs from the client.
export async function addViewer() {
  const workspace = await getWorkspace();
  if (!workspace || workspace.members.size > 1) return false;
  const userId = randomUUID();
  workspace.members.add(userId);
  await signIn(workspace.id, userId);
  return true;
}

export async function revokeViewer() {
  const workspace = await getWorkspace();
  return workspace?.members.delete(workspace.userId) ?? false;
}

async function requireAccess(workspaceId: string, viewerId: string) {
  const workspace = await getWorkspace();
  if (workspace?.id !== workspaceId || workspace.userId !== viewerId) notFound();
}

// Model the async database read with a snapshot of the in-memory rows.
function loadTodos(workspaceId: string, viewerId: string) {
  const todos = workspaces.get(workspaceId)?.todos ?? [];
  return Promise.resolve(
    todos.filter((todo) => todo.authorId === viewerId).map((todo) => ({ ...todo })),
  );
}

async function readList(workspaceId: string, viewerId: string, label?: Label) {
  "use cache";
  const lists = label ? [label] : labels;
  cacheTags(...lists.map((name) => tags.list(workspaceId, name)));
  const todos = await loadTodos(workspaceId, viewerId);
  return todos.filter((todo) => lists.includes(todo.label));
}

async function readTodo(workspaceId: string, viewerId: string, id: string) {
  "use cache";
  cacheTags(tags.todo(workspaceId, id));
  const todos = await loadTodos(workspaceId, viewerId);
  const todo = todos.find((item) => item.id === id);
  // A new revision lets the browser tests detect invalidation even if the data is unchanged.
  return { todo, revision: randomUUID() };
}

export const queries = {
  list: gated(requireAccess, readList),
  todo: gated(requireAccess, readTodo),
};
