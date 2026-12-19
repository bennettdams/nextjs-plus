import { addViewer, revokeViewer } from "../../workspace/store";

// Only the test app exposes these controls. Neither operation invalidates the cache.
export async function POST() {
  return new Response(null, { status: (await addViewer()) ? 204 : 403 });
}

export async function DELETE() {
  return new Response(null, { status: (await revokeViewer()) ? 204 : 403 });
}
