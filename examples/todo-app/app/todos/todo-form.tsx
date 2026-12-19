"use client";

import Link from "next/link";
import { useActionForm } from "nextjs-plus/actions/client";
import { routes } from "../routes";
import { createTodo, saveTodo } from "./actions";
import { labels } from "./filters";
import { todoOptions, todoSchema } from "./todo-schema";

type Todo = { id: string; title: string; label: (typeof labels)[number]; hours: number | null };

export function TodoForm({ todo }: { todo?: Todo }) {
  const form = useActionForm(todoSchema, todo ? saveTodo.bind(null, todo.id) : createTodo, {
    ...todoOptions,
    ...(!todo && { permalink: routes.newTodo.href() }),
  });
  const defaults = todo ? (form.saved ?? todo) : undefined;
  const draft = form.result?.status === "error" ? form.result.draft : undefined;

  function messages(name: keyof typeof form.fields) {
    // Reserve a line so a blur error cannot move the button during a click.
    return (
      <p id={form.errorId(name)} aria-live="polite" style={{ minHeight: "1lh" }}>
        {form.fieldErrors(name).join(" ")}
      </p>
    );
  }

  return (
    <form {...form.props}>
      <label>
        Title
        <input
          {...form.fieldProps("title", { "aria-describedby": "title-help" })}
          required
          defaultValue={draft?.title ?? defaults?.title ?? ""}
        />
      </label>
      <p id="title-help">Use a unique title.</p>
      {messages("title")}
      <label>
        Estimated hours
        <input
          {...form.fieldProps("hours")}
          type="number"
          min="0"
          step="any"
          defaultValue={draft?.hours ?? defaults?.hours ?? ""}
        />
      </label>
      {messages("hours")}
      <fieldset>
        <legend>List</legend>
        {labels.map((label) => (
          <label key={label}>
            <input
              type="radio"
              {...form.fieldProps("label")}
              value={label}
              defaultChecked={(draft?.label ?? defaults?.label ?? "home") === label}
            />
            {label}
          </label>
        ))}
      </fieldset>
      {messages("label")}
      <p aria-live="polite">{form.rootErrors.join(" ")}</p>
      <button disabled={form.isPending}>
        {form.isPending ? "Saving…" : todo ? "Save changes" : "Create todo"}
      </button>
      <button type="reset">Reset</button>
      <p role="status">{form.result?.status === "success" && "Saved " + form.result.data.title}</p>
      {!todo && form.saved && (
        <Link href={routes.todo.href({ todoId: form.saved.id })}>
          Edit last todo: {form.saved.title}
        </Link>
      )}
    </form>
  );
}
