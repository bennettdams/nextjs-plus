"use client";

import { useActionForm } from "nextjs-plus/client";
import { saveEstimate } from "./actions";
import { estimateSchema } from "./schema";

export function EstimateForm({ locale }: { locale: string }) {
  const form = useActionForm(estimateSchema, saveEstimate, { locale });
  return (
    <form {...form.props}>
      <label>
        Hours
        <input {...form.fieldProps("hours")} />
      </label>
      <p id={form.errorId("hours")}>{form.fieldError("hours")}</p>
      <button disabled={form.isPending}>Save</button>
      <p role="status">{form.saved && `Saved ${form.saved.hours}`}</p>
    </form>
  );
}
