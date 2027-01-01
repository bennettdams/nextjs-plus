"use client";

import { useActionForm } from "nextjs-plus/client";
import { useRef } from "react";
import { saveBatch } from "./actions";
import { batchSchema } from "./schema";

const initialValues = {
  todos: [
    { id: "42", title: "Buy milk", priority: 8 },
    { id: "43", title: "", priority: 5 },
  ],
};

export default function BatchEditor() {
  const nextId = useRef(44);
  const form = useActionForm(batchSchema, saveBatch, {
    initialValues,
    rowKey: { todos: (todo) => todo.id },
  });

  function addTodo() {
    const id = String(nextId.current++);
    form.setValue("todos", (rows) => [...rows, { id, title: "", priority: 5 }]);
  }

  return (
    <form {...form.props}>
      {form.values.todos.map((todo, index) => {
        const path = ["todos", index, "title"] as const;
        function update(change: Partial<Pick<typeof todo, "title" | "priority">>) {
          form.setValue("todos", (rows) =>
            rows.map((row) => (row.id === todo.id ? { ...row, ...change } : row)),
          );
        }
        return (
          <fieldset key={todo.id}>
            <legend>Todo {index + 1}</legend>
            <label>
              Title
              <input
                {...form.aria(path)}
                value={todo.title}
                onChange={(event) => update({ title: event.currentTarget.value })}
              />
            </label>
            <p id={form.errorId(path)} style={{ minHeight: "1lh" }}>
              {form.fieldError(path)}
            </p>
            <label>
              Priority
              <input
                type="range"
                min={0}
                max={10}
                value={todo.priority}
                {...form.aria(["todos", index, "priority"])}
                onChange={(event) => update({ priority: event.currentTarget.valueAsNumber })}
              />
            </label>
            <button
              type="button"
              onClick={() =>
                form.setValue("todos", (rows) => rows.filter((row) => row.id !== todo.id))
              }
            >
              Remove
            </button>
          </fieldset>
        );
      })}
      <p role="alert">{form.rootErrors.join(" ")}</p>
      <button type="button" onClick={addTodo}>
        Add todo
      </button>
      <button disabled={form.isPending}>Save</button>
      <button type="reset">Reset</button>
      <p role="status">{form.saved && `Saved ${form.saved.count}`}</p>
    </form>
  );
}
