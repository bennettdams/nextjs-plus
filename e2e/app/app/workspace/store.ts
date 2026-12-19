import "server-only";
import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";

export const examples = [
  { title: "Buy milk", status: "open", label: "home" },
  { title: "Water the plants", status: "done", label: "work" },
] as const;

type Todo = {
  id: string;
  authorId: string;
  title: string;
  status: "open" | "done";
  label: "home" | "work";
  hours?: number | null;
};
type Workspace = { name: string; userId: string; todos: Todo[] };

// The single-process test server can load the pages in separate bundles.
// Share the fixture across requests, but give each browser a fresh copy.
const store = globalThis as typeof globalThis & { workspaces?: Map<string, Workspace> };
const workspaces = (store.workspaces ??= new Map<string, Workspace>());

export async function createWorkspace(name: string) {
  const session = randomUUID();
  const userId = randomUUID();
  const todos = examples.map((todo) => ({ ...todo, id: randomUUID(), authorId: userId }));
  workspaces.set(session, { name, userId, todos });
  setTimeout(() => workspaces.delete(session), 3_600_000).unref();
  (await cookies()).set("session", session, { httpOnly: true, sameSite: "lax", maxAge: 3600 });
}

export async function getWorkspace() {
  const session = (await cookies()).get("session")?.value;
  return session ? workspaces.get(session) : undefined;
}
