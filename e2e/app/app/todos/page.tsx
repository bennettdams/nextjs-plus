import Link from "next/link";
import { Suspense } from "react";
import { routes } from "./routes";
import { LabelForm, StatusFilter } from "./status-filter";

const todos = [
  { title: "Buy milk", status: "open", label: "home" },
  { title: "Water the plants", status: "done", label: "work" },
] as const;

async function Results(props: PageProps<"/todos">) {
  const values = await routes.todos.parseSearchParams(props, { onInvalid: "fallback" });
  const visible = todos.filter(
    (todo) =>
      (!values.q || todo.title.toLowerCase().includes(values.q.toLowerCase())) &&
      (!values.status || todo.status === values.status) &&
      (!values.labels || values.labels.includes(todo.label)),
  );

  return (
    <>
      <StatusFilter />
      <p>Page {values.page}</p>
      <LabelForm />
      <ul>
        {visible.map((todo) => (
          <li key={todo.title}>
            <Link href={routes.todo.href({ todoId: todo.title }, values)}>{todo.title}</Link>
          </li>
        ))}
      </ul>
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
