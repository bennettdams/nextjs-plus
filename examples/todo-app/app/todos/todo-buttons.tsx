"use client";

import { withCallbacks } from "nextjs-plus/actions/client";
import { createContext, useActionState, useContext, useState, type ReactNode } from "react";
import { changeTodo } from "./actions";
import { changeFields, changeSchema } from "./todo-schema";

const Notice = createContext<((text: string) => void) | null>(null);

// A successful change can remove the submitting row from the filtered list.
export function TodoList({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState("");
  return (
    <Notice value={setMessage}>
      <p role="status">{message}</p>
      {message && <button onClick={() => setMessage("")}>Dismiss</button>}
      <ul>{children}</ul>
    </Notice>
  );
}

export function TodoButtons({ id, title, done }: { id: string; title: string; done: boolean }) {
  const notify = useContext(Notice);
  const [result, action, pending] = useActionState(
    withCallbacks(changeTodo, {
      onSuccess: ({ intent }) =>
        notify?.(`${intent === "complete" ? "Completed" : "Deleted"} ${title}`),
      onError: () => notify?.(""),
    }),
    null,
  );
  return (
    <form action={action}>
      <input type="hidden" name={changeFields.todoId} value={id} />
      {!done && (
        <button
          name={changeFields.intent}
          value={changeSchema.shape.intent.enum.complete}
          disabled={pending}
        >
          Complete
        </button>
      )}
      <button
        name={changeFields.intent}
        value={changeSchema.shape.intent.enum.delete}
        disabled={pending}
      >
        Delete
      </button>
      {result?.status === "error" && (
        <p role="alert">{result.issues.map((issue) => issue.message).join(" ")}</p>
      )}
    </form>
  );
}
