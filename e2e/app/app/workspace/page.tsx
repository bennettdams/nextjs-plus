"use client";

import Link from "next/link";
import { useActionState } from "react";
import { startWorkspace } from "./actions";

export default function Page() {
  const [state, action, pending] = useActionState(startWorkspace, null, "/workspace");
  return (
    <main>
      <h1>New workspace</h1>
      {state?.result.status === "success" ? (
        <Link href="/todos">Open {state.result.data.name}</Link>
      ) : (
        <form action={action}>
          <label>
            Workspace name
            <input name="name" defaultValue={state?.name} readOnly={pending} />
          </label>
          <button disabled={pending}>Create workspace</button>
          {state && (
            <p role="alert">{state.result.issues.map((issue) => issue.message).join(" ")}</p>
          )}
        </form>
      )}
    </main>
  );
}
