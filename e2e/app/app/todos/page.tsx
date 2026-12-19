import Link from "next/link";
import { Suspense } from "react";
import { routes } from "../routes";
import { examples, getWorkspace, queries } from "../workspace/store";
import { StatusFilter } from "./status-filter";
import { TodoButtons, TodoList } from "./todo-buttons";

async function Results(props: PageProps<"/todos">) {
  const values = await routes.todos.parseSearchParams(props, { onInvalid: "fallback" });
  const workspace = await getWorkspace();
  const label = values.labels?.length === 1 ? values.labels[0] : undefined;
  const todos = workspace ? await queries.list(workspace.id, workspace.userId, label) : examples;
  const visible = todos.filter(
    (todo) =>
      (!values.q || todo.title.toLowerCase().includes(values.q.toLowerCase())) &&
      (!values.status || todo.status === values.status) &&
      (!values.labels || values.labels.includes(todo.label)),
  );

  return (
    <>
      {workspace ? (
        <>
          <p>{workspace.name}</p>
          <Link href={routes.newTodo.href()}>New todo</Link>
        </>
      ) : (
        <Link href={routes.workspace.href()}>New workspace</Link>
      )}
      <StatusFilter>
        <p>Page {values.page}</p>
      </StatusFilter>
      <TodoList>
        {visible.map((todo) => (
          <li key={"id" in todo ? todo.id : todo.title}>
            <Link href={routes.todo.href({ todoId: "id" in todo ? todo.id : todo.title }, values)}>
              {todo.title}
            </Link>
            {"id" in todo && (
              <TodoButtons id={todo.id} title={todo.title} done={todo.status === "done"} />
            )}
          </li>
        ))}
      </TodoList>
    </>
  );
}

export default function Page(props: PageProps<"/todos">) {
  return (
    <main>
      <h1>Todos</h1>
      <Suspense fallback={<p>Loading todos…</p>}>
        <Results {...props} />
      </Suspense>
    </main>
  );
}
