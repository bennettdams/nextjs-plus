import { param, route } from "nextjs-plus";
import { filters } from "./todos/filters";

// Public examples use titles as IDs. Workspace todos use UUIDs.
const params = { todoId: param.string() };

export const routes = {
  workspace: route("/workspace"),
  todos: route("/todos", { search: filters }),
  newTodo: route("/todos/new"),
  todo: route("/todos/[todoId]", { params, search: filters }),
  todosApi: route("/api/todos", { search: filters }),
  todoApi: route("/api/todos/[todoId]", { params, search: filters }),
};
