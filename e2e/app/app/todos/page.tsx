import Link from "next/link";
import { Suspense } from "react";
import { filters, labels } from "./filters";
import { routes } from "./routes";
import { StatusFilter } from "./status-filter";

const todos = [
  { title: "Buy milk", status: "open", label: "home" },
  { title: "Water the plants", status: "done", label: "work" },
] as const;

async function Results(props: PageProps<"/todos">) {
  const values = await routes.todos.parseSearchParams(props, { onInvalid: "fallback" });
  const visible = todos.filter(
    (todo) =>
      (!values.status || todo.status === values.status) &&
      (!values.labels || values.labels.includes(todo.label)),
  );

  return (
    <>
      {/* Remount to discard the uncontrolled page input and its error when filters change.
          A page-only key would keep a rejected draft when switching status on page 1. */}
      <StatusFilter key={JSON.stringify(values)} />
      <p>Page {values.page}</p>
      <form method="get" key={values.labels?.join(",")}>
        {values.status && <input type="hidden" name={filters.keys.status} value={values.status} />}
        <label>
          Labels
          <select name={filters.keys.labels} multiple defaultValue={values.labels ?? []}>
            {labels.map((label) => (
              <option key={label} value={label}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <button>Apply labels</button>
      </form>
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
