import { route } from "nextjs-plus/routes";
import { filters } from "./todos/filters";

export const routes = {
  workspace: route("/workspace"),
  todos: route("/todos", { search: filters }),
  newTodo: route("/todos/new"),
  todo: route("/todos/[todoId]", { search: filters }),
  todosApi: route("/api/todos", { search: filters }),
  todoApi: route("/api/todos/[todoId]", { search: filters }),
};
