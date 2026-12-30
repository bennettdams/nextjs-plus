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
  const [rating, setRating] = useState<number | null>(null);
  const [notice, setNotice] = useState("");
  const form = useActionForm(ratingSchema, saveRating, { onReset: () => setRating(null) });
  const skipRating = withCallbacks(skip, { onSuccess: setNotice });
  const { name, ...aria } = form.fieldProps("rating");
  return (
    <form {...form.props}>
      <div
        {...aria}
        role="slider"
        tabIndex={0}
        aria-label="Rating"
        aria-valuemin={0}
        aria-valuemax={9}
        aria-valuenow={rating ?? 0}
        onKeyDown={(event) => {
          if (!/^\d$/.test(event.key)) return;
          setRating(Number(event.key));
          form.validateField("rating");
        }}
      >
        {rating ?? "—"}
      </div>
      <input type="hidden" name={name} value={rating ?? ""} />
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
