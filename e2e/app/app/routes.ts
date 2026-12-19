import { route } from "nextjs-plus/routes";
import { controlFilters } from "./controls/filters";
import { filters } from "./todos/filters";

export const routes = {
  controls: route("/controls", { search: controlFilters }),
  formData: route("/form-data"),
  formDataApi: route("/api/form-data"),
  workspace: route("/workspace"),
  todos: route("/todos", { search: filters }),
  newTodo: route("/todos/new"),
  todo: route("/todos/[todoId]", { search: filters }),
  todosApi: route("/api/todos", { search: filters }),
  todoApi: route("/api/todos/[todoId]", { search: filters }),
};
