import { route } from "nextjs-plus/routes";
import { filters } from "./filters";

export const routes = {
  todos: route("/todos", { search: filters }),
  todo: route("/todos/[todoId]", { search: filters }),
  todosApi: route("/api/todos", { search: filters }),
  todoApi: route("/api/todos/[todoId]", { search: filters }),
};
