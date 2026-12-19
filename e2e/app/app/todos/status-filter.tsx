"use client";

import { parseFormData } from "nextjs-plus/form-data";
import { defineSearchParams, sp } from "nextjs-plus/search-params";
import { useSearchParamsState } from "nextjs-plus/search-params/client";
import { Fragment, useState, type ReactNode } from "react";
import { routes } from "../routes";
import { filters, labels, labelsSchema, pageSchema, type Filters } from "./filters";

const view = defineSearchParams({ compact: sp.boolean().default(false) });

function RetainedFilters({ values }: { values: Parameters<typeof filters.serialize>[0] }) {
  return Array.from(filters.serialize(values), ([name, value], index) => (
    <input key={index} type="hidden" name={name} value={value} />
  ));
}

function LabelSelection({
  values,
  onApply,
}: {
  values: Filters;
  onApply: (labels: Filters["labels"]) => void;
}) {
  const [error, setError] = useState("");
  return (
    <form
      method="get"
      action={routes.todos.href()}
      onSubmit={(event) => {
        event.preventDefault();
        const result = parseFormData(labelsSchema, new FormData(event.currentTarget));
        if (!result.success) {
          setError("Choose a valid label.");
          return;
        }
        setError("");
        onApply(result.data.labels);
      }}
    >
      <RetainedFilters values={{ ...values, labels: null, page: null }} />
      <label>
        Labels
        <select name={filters.keys.labels} multiple defaultValue={values.labels ?? []}>
          {labels.map((label) => (
            <option key={label} value={label}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <button>Apply labels</button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}

export function StatusFilter({ children }: { children: ReactNode }) {
  const { values, set, reset, isPending } = useSearchParamsState(filters, { history: "push" });
  const display = useSearchParamsState(view, { navigation: "shallow" });
  // Reset must also discard drafts when no URL value changes.
  const [resetCount, setResetCount] = useState(0);
  return (
    <>
      <nav aria-label="Filter todos" aria-busy={isPending}>
        <button
          aria-pressed={values.status === null}
          onClick={() => set({ status: null, page: null })}
        >
          All
        </button>
        <button
          aria-pressed={values.status === "open"}
          onClick={() => set({ status: "open", page: null })}
        >
          Open
        </button>
        <button
          aria-pressed={values.status === "done"}
          onClick={() => set({ status: "done", page: null })}
        >
          Done
        </button>
        <button
          onClick={() => {
            setResetCount((count) => count + 1);
            reset();
          }}
        >
          Reset filters
        </button>
        <button
          aria-pressed={display.values.compact}
          onClick={() =>
            display.values.compact
              ? display.reset()
              : display.set({ compact: true }, { history: "push" })
          }
        >
          Compact view
        </button>
      </nav>
      {!display.values.compact && <Search />}
      <Fragment key={resetCount}>
        <PageForm key={filters.serialize(values).toString()} />
        {children}
        <LabelSelection
          key={filters.serialize({ labels: values.labels }).toString()}
          values={values}
          onApply={(labels) => set({ labels, page: null })}
        />
      </Fragment>
    </>
  );
}

function Search() {
  const { values, set } = useSearchParamsState(filters);
  return (
    <form
      method="get"
      action={routes.todos.href()}
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        set({ q: values.q, page: null });
      }}
    >
      <RetainedFilters values={{ ...values, q: null, page: null }} />
      <label>
        Search todos
        <input
          type="search"
          name={filters.keys.q}
          value={values.q ?? ""}
          onChange={(event) => set({ q: event.target.value, page: null }, { debounceMs: 300 })}
        />
      </label>
      <button>Search</button>
    </form>
  );
}

function PageForm() {
  const { values, set } = useSearchParamsState(filters);
  const [error, setError] = useState("");
  return (
    <form
      method="get"
      action={routes.todos.href()}
      onSubmit={(event) => {
        event.preventDefault();
        const result = parseFormData(pageSchema, new FormData(event.currentTarget));
        if (!result.success) {
          setError(result.error.issues.map((issue) => issue.message).join(" "));
          return;
        }
        setError("");
        set(result.data, { history: "push" });
      }}
    >
      <RetainedFilters values={{ ...values, page: null }} />
      <label>
        Go to page
        <input type="number" step="any" name={filters.keys.page} defaultValue={values.page} />
      </label>
      <button>Go</button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
