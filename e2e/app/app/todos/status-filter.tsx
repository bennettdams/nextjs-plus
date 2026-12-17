"use client";

import { defineSearchParams, sp } from "nextjs-plus/search-params";
import { useSearchParamsState } from "nextjs-plus/search-params/client";
import { useState } from "react";
import { z } from "zod";
import { filters, labels } from "./filters";

const view = defineSearchParams({ compact: sp.boolean().default(false) });

export function LabelForm() {
  const { values, set } = useSearchParamsState(filters, { history: "push" });
  return (
    <form
      method="get"
      key={values.labels?.join(",")}
      onSubmit={(event) => {
        event.preventDefault();
        const selected = new FormData(event.currentTarget).getAll(filters.keys.labels);
        set({ labels: labels.filter((label) => selected.includes(label)), page: null });
      }}
    >
      {values.status && <input type="hidden" name={filters.keys.status} value={values.status} />}
      {values.q && <input type="hidden" name={filters.keys.q} value={values.q} />}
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
    </form>
  );
}

export function StatusFilter() {
  const { values, set, reset, isPending } = useSearchParamsState(filters, { history: "push" });
  const display = useSearchParamsState(view, { navigation: "shallow" });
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
        <button onClick={() => reset()}>Reset filters</button>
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
      <PageForm key={JSON.stringify(values)} />
    </>
  );
}

function Search() {
  const { values, set } = useSearchParamsState(filters);
  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        set({ q: values.q });
      }}
    >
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
      onSubmit={(event) => {
        event.preventDefault();
        const page = new FormData(event.currentTarget).get(filters.keys.page);
        try {
          set({ page: page === "" ? null : Number(page) }, { history: "push" });
          setError("");
        } catch (error) {
          if (!(error instanceof z.ZodError)) throw error;
          setError(error.issues.map((issue) => issue.message).join(" "));
        }
      }}
    >
      <label>
        Go to page
        <input type="number" step="any" name={filters.keys.page} defaultValue={values.page} />
      </label>
      <button>Go</button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
