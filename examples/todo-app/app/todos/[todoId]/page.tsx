import Link from "next/link";
import { Suspense } from "react";
import { routes } from "../../routes";
import { getSession, queries } from "../../workspace/store";
import { changeSchema } from "../todo-schema";
import { TodoForm } from "../todo-form";

async function Detail(props: PageProps<"/todos/[todoId]">) {
  const filters = await routes.todo.parseSearchParams(props);
  const { todoId } = await props.params;
  const session = await getSession();
  const detail =
    session && changeSchema.shape.todoId.safeParse(todoId).success
      ? await queries.todo(session.workspaceId, session.userId, todoId)
      : undefined;
  const todo = detail?.todo;
  return (
    <>
      <h1 data-test-revision={detail?.revision}>
        {todo?.title ?? (session ? "Todo unavailable." : decodeURIComponent(todoId))}
      </h1>
      {todo && (
        <TodoForm
          key={todo.id}
          todo={{ id: todo.id, title: todo.title, label: todo.label, hours: todo.hours ?? null }}
        />
      )}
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
