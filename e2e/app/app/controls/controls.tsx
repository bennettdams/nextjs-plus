"use client";

import Link from "next/link";
import { defineSearchParams, sp } from "nextjs-plus/search-params";
import { useSearchParamsState } from "nextjs-plus/search-params/client";
import { useState } from "react";

const filters = defineSearchParams({ q: sp.string(), tag: sp.string(), wide: sp.boolean() });

function Field({ name, label }: { name: "q" | "tag"; label: string }) {
  const { values, set } = useSearchParamsState(filters);
  return (
    <input
      aria-label={label}
      value={values[name] ?? ""}
      onChange={(event) => set({ [name]: event.target.value }, { debounceMs: 300 })}
    />
  );
}

export function Controls() {
  const [search, showSearch] = useState(true);
  const [tags, showTags] = useState(true);
  const { values, set, isPending, cancelPending } = useSearchParamsState(filters, {
    selectHistoryState(state) {
      return state && typeof state === "object" && "selection" in state
        ? { selection: state.selection }
        : null;
    },
  });
  return (
    <main aria-busy={isPending}>
      {search && <Field name="q" label="Search" />}
      {tags && <Field name="tag" label="Tags" />}
      <Field name="q" label="Second search" />
      <button onClick={() => showSearch(false)}>Hide search</button>
      <button onClick={() => showTags(false)}>Hide tags</button>
      <button
        aria-pressed={!!values.wide}
        onClick={() => set({ wide: values.wide ? null : true }, { navigation: "shallow" })}
      >
        Wide view
      </button>
      <button onClick={() => set({ wide: true }, { navigation: "shallow", history: "push" })}>
        Push wide view
      </button>
      <button onClick={() => set({ wide: null }, { navigation: "shallow" })}>Narrow view</button>
      <Link
        href="/todos"
        data-search-params="manual"
        onNavigate={(event) => {
          if (window.confirm("Leave this page?")) cancelPending();
          else event.preventDefault();
        }}
      >
        Leave
      </Link>
      <a href="#help" onClick={(event) => event.preventDefault()}>
        Help
      </a>
    </main>
  );
}
