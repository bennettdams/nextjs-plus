import { testRevision } from "../test-revision";
import { cacheTags } from "nextjs-plus/server";
import { tags } from "../../todos/tags";
import { examples } from "../../workspace/store";

// eslint-disable-next-line @typescript-eslint/require-await -- Next.js requires an async cache scope.
export default async function Examples() {
  "use cache";
  cacheTags(tags.examples);
  return (
    <main>
      <h1>Workspace templates</h1>
      <p>Revision {testRevision()}</p>
      <ul>
        {examples.map((todo) => (
          <li key={todo.title}>{todo.title}</li>
        ))}
      </ul>
    </main>
  );
}
