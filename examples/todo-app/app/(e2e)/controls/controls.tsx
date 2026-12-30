"use client";

import Link from "next/link";
import { useSearchParamsState } from "nextjs-plus/client";
import { useState } from "react";
import { routes } from "../../routes";
import { controlFilters as filters } from "./filters";

function Field({
  name,
  label,
}: {
  name: typeof filters.keys.q | typeof filters.keys.tag;
  label: string;
}) {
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
  const [snapshot, remember] = useState<typeof values>();
  return (
    <main aria-busy={isPending}>
      <button aria-pressed={snapshot === values} onClick={() => remember(values)}>
        Remember filters
      </button>
      {search && <Field name={filters.keys.q} label="Search" />}
      {tags && <Field name={filters.keys.tag} label="Tags" />}
      <Field name={filters.keys.q} label="Second search" />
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
        href={routes.todos.href()}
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
