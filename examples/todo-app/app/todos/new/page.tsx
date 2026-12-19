import Link from "next/link";
import { routes } from "../../routes";
import { TodoForm } from "../todo-form";

export default function Page() {
  return (
    <main>
      <h1>New todo</h1>
      <TodoForm />
      <Link href={routes.todos.href()}>Back to todos</Link>
    </main>
  );
}
