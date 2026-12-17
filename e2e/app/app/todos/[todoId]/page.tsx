import Link from "next/link";
import { Suspense } from "react";
import { routes } from "../routes";

async function Detail(props: PageProps<"/todos/[todoId]">) {
  const filters = await routes.todo.parseSearchParams(props);
  const { todoId } = await props.params;
  return (
    <>
      <h1>{decodeURIComponent(todoId)}</h1>
      <Link href={routes.todos.href(filters)}>Back to todos</Link>
    </>
  );
}

export default function Page(props: PageProps<"/todos/[todoId]">) {
  return (
    <main>
      <Suspense fallback={<p>Loading todo…</p>}>
        <Detail {...props} />
      </Suspense>
    </main>
  );
}
