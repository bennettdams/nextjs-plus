import { revalidateTags } from "nextjs-plus/server";
import { tags } from "../../../todos/tags";
import { getWorkspace } from "../../../workspace/store";

export async function POST() {
  if (!(await getWorkspace())) return new Response(null, { status: 401 });
  revalidateTags({ profile: "max" }, tags.examples);
  return new Response(null, { status: 204 });
}
