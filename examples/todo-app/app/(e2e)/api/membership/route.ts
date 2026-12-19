import { randomUUID } from "node:crypto";
import { getWorkspace, signIn } from "../../../workspace/store";

// Give the browser a second member in its own workspace, without accepting IDs from the client.
// Neither operation invalidates the cache.
export async function POST() {
  const workspace = await getWorkspace();
  if (!workspace || workspace.members.size > 1) return new Response(null, { status: 403 });
  const userId = randomUUID();
  workspace.members.add(userId);
  await signIn(workspace.id, userId);
  return new Response(null, { status: 204 });
}

// Revoke the current member's access but keep their session.
export async function DELETE() {
  const workspace = await getWorkspace();
  const revoked = workspace?.members.delete(workspace.userId) ?? false;
  return new Response(null, { status: revoked ? 204 : 403 });
}
