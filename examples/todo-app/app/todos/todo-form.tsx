"use client";

import Link from "next/link";
import { useActionForm, type ActionForm } from "nextjs-plus/client";
import type { z } from "zod";
import { routes } from "../routes";
import { createTodo, saveTodo } from "./actions";
import { labels } from "./filters";
import { editSchema, hoursText, todoFields, todoSchema } from "./todo-schema";

type Todo = z.output<typeof editSchema>;

export function TodoForm({ todo }: { todo?: Todo }) {
  return todo ? <EditTodo key={todo.id} todo={todo} /> : <NewTodo />;
}

function NewTodo() {
  const form = useActionForm(todoSchema, createTodo, {
    initialValues: { title: "", hours: "", label: "home" },
    onSuccess: (_, form) => form.reset(),
  });
  return <Editor form={form} />;
}

function draft({ id, title, label, hours }: Todo) {
  return { id, title, label, hours: hours === null ? "" : hoursText.encode(hours) };
}

function EditTodo({ todo }: { todo: Todo }) {
  const form = useActionForm(editSchema, saveTodo, {
    initialValues: draft(todo),
    onSuccess: (saved, form) => form.reset(draft(saved)),
  });
  return <Editor form={form} todo={todo} />;
}

type EditorProps = {
  form: ActionForm<typeof todoSchema, typeof createTodo>;
  todo?: Todo;
};

function Editor({ form, todo }: EditorProps) {
  function messages(name: keyof typeof form.values) {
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
        <input {...form.fieldProps("title", { "aria-describedby": "title-help" })} required />
      </label>
      <p id="title-help">Use a unique title.</p>
      {messages("title")}
      <label>
        Estimated hours
        <input {...form.fieldProps("hours")} inputMode="decimal" />
      </label>
      {messages("hours")}
      <fieldset>
        <legend>List</legend>
        {labels.map((label) => (
          <label key={label}>
            <input
              type="radio"
              {...form.aria("label")}
              name={todoFields.label}
              value={label}
              checked={form.values.label === label}
              onChange={() => form.setValue("label", label)}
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
