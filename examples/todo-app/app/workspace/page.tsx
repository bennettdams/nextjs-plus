"use client";

import Link from "next/link";
import { useActionForm } from "nextjs-plus/actions/client";
import { routes } from "../routes";
import { startWorkspace } from "./actions";
import { workspaceSchema } from "./schema";

export default function Page() {
  const form = useActionForm(workspaceSchema, startWorkspace, {
    permalink: routes.workspace.href(),
  });
  const errors = [...form.fieldErrors("name"), ...form.rootErrors];

  return (
    <main>
      <h1>New workspace</h1>
      {form.result?.status === "success" ? (
        <Link href={routes.todos.href()}>Open {form.result.data.name}</Link>
      ) : (
        <form {...form.props}>
          <label>
            Workspace name
            <input
              {...form.fieldProps("name")}
              defaultValue={form.result?.name ?? ""}
              readOnly={form.isPending}
            />
          </label>
          <button disabled={form.isPending}>Create workspace</button>
          {errors.length > 0 && (
            <p role="alert" id={form.errorId("name")}>
              {errors.join(" ")}
            </p>
          )}
        </form>
      )}
    </main>
  );
}
