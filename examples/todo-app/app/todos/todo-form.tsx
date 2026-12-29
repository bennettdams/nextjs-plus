"use client";

import Link from "next/link";
import { useActionForm, type ActionForm } from "nextjs-plus/client";
import type { ReactNode } from "react";
import type { z } from "zod";
import { routes } from "../routes";
import { createTodo, saveTodo } from "./actions";
import { labels } from "./filters";
import { editSchema, todoOptions, todoSchema } from "./todo-schema";

type Todo = z.input<typeof editSchema>;

export function TodoForm({ todo }: { todo?: Todo }) {
  return todo ? <EditTodo todo={todo} /> : <NewTodo />;
}

function NewTodo() {
  const form = useActionForm(todoSchema, createTodo, {
    ...todoOptions,
    permalink: routes.newTodo.href(),
  });
  return <Editor form={form} />;
}

function EditTodo({ todo }: { todo: Todo }) {
  const form = useActionForm(editSchema, saveTodo, todoOptions);
  return (
    <Editor form={form} todo={todo}>
      <input {...form.hiddenProps("id", todo.id)} />
    </Editor>
  );
}

type EditorProps = {
  form: ActionForm<typeof todoSchema, typeof createTodo>;
  todo?: Todo;
  children?: ReactNode;
};

function Editor({ form, todo, children }: EditorProps) {
  const defaults = todo ? (form.saved ?? todo) : undefined;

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
      {children}
      <label>
        Title
        <input
          {...form.fieldProps("title", { "aria-describedby": "title-help" })}
          required
          defaultValue={defaults?.title ?? ""}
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
          defaultValue={defaults?.hours ?? ""}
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
              defaultChecked={(defaults?.label ?? "home") === label}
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
