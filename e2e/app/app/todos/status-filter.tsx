"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { z } from "zod";
import { filters, type Filters } from "./filters";

export function StatusFilter() {
  const router = useRouter();
  const values = filters.parse(useSearchParams());
  const [error, setError] = useState("");

  function navigate(status: Filters["status"], page: number | null) {
    try {
      const query = filters.serialize({ ...values, status, page }).toString();
      setError("");
      router.push(query ? `/todos?${query}` : "/todos");
    } catch (error) {
      if (!(error instanceof z.ZodError)) throw error;
      setError(error.issues.map((issue) => issue.message).join(" "));
    }
  }

  return (
    <>
      <nav aria-label="Filter todos">
        <button aria-pressed={values.status === null} onClick={() => navigate(null, null)}>
          All
        </button>
        <button aria-pressed={values.status === "open"} onClick={() => navigate("open", null)}>
          Open
        </button>
        <button aria-pressed={values.status === "done"} onClick={() => navigate("done", null)}>
          Done
        </button>
      </nav>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const page = new FormData(event.currentTarget).get(filters.keys.page);
          navigate(values.status, page === "" ? null : Number(page));
        }}
      >
        <label>
          Go to page
          <input type="number" step="any" name={filters.keys.page} defaultValue={values.page} />
        </label>
        <button>Go</button>
        {error && <p role="alert">{error}</p>}
      </form>
    </>
  );
}
