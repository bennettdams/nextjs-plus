"use client";

import { ok, type ActionResult } from "nextjs-plus";
import { useActionForm, withCallbacks } from "nextjs-plus/client";
import { useState } from "react";
import { saveRating } from "./actions";
import { ratingSchema } from "./schema";

// Client code can return the same results as a Server Action.
function skip(): Promise<ActionResult<string>> {
  return Promise.resolve(ok("Skipped"));
}

export function RatingForm() {
  const [notice, setNotice] = useState("");
  const form = useActionForm(ratingSchema, saveRating, {
    initialValues: { rating: null, source: "" },
    onSuccess: (_, form) => form.reset(),
  });
  const skipRating = withCallbacks(skip, { onSuccess: setNotice });
  const { rating } = form.values;
  return (
    <form {...form.props}>
      <div
        {...form.aria("rating")}
        role="slider"
        tabIndex={0}
        aria-label="Rating"
        aria-valuemin={0}
        aria-valuemax={9}
        aria-valuenow={rating ?? 0}
        onKeyDown={(event) => {
          if (!/^\d$/.test(event.key)) return;
          form.setValue("rating", Number(event.key));
        }}
      >
        {rating ?? "—"}
      </div>
      <p id={form.errorId("rating")} style={{ minHeight: "1lh" }}>
        {form.fieldError("rating")}
      </p>
      <label>
        Source
        <input {...form.fieldProps("source")} />
      </label>
      <p id={form.errorId("source")} style={{ minHeight: "1lh" }}>
        {form.fieldError("source")}
      </p>
      <button disabled={form.isPending}>{form.isPending ? "Saving…" : "Save"}</button>
      <button type="reset">Reset</button>
      <button type="button" onClick={() => void skipRating()}>
        Skip
      </button>
      <p role="status">{notice || (form.saved && JSON.stringify(form.saved))}</p>
    </form>
  );
}
