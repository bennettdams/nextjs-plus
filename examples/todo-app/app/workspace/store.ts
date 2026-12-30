import "server-only";
import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { cacheTags, guarded } from "nextjs-plus/server";
import { testRevision } from "../(e2e)/test-revision";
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

// A stand-in for your database. Next.js can load pages in separate bundles,
// so keep the data on globalThis to share it across all of them.
const store = globalThis as typeof globalThis & {
  sessions?: Map<string, Session>;
  workspaces?: Map<string, Workspace>;
};
const sessions = (store.sessions ??= new Map<string, Session>());
const workspaces = (store.workspaces ??= new Map<string, Workspace>());

export async function signIn(workspaceId: string, userId: string) {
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
  return { todo, revision: testRevision() };
}

export const queries = {
  list: guarded(requireAccess, readList),
  todo: guarded(requireAccess, readTodo),
};
