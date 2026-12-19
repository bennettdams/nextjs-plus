import Link from "next/link";
import { Suspense } from "react";
import { routes } from "../../routes";
import { getWorkspace } from "../../workspace/store";
import { TodoForm } from "../todo-form";

async function Detail(props: PageProps<"/todos/[todoId]">) {
  const filters = await routes.todo.parseSearchParams(props);
  const { todoId } = await props.params;
  const workspace = await getWorkspace();
  const todo = workspace?.todos.find(
    (item) => item.id === todoId && item.authorId === workspace.userId,
  );
  return (
    <>
      <h1>{todo?.title ?? (workspace ? "Todo unavailable." : decodeURIComponent(todoId))}</h1>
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
