"use client";

import { useRouter } from "next/navigation";
import { useActionForm } from "nextjs-plus/client";
import { saveEstimate } from "./actions";
import { estimateSchema } from "./schema";

export function EstimateForm({ locale }: { locale: string }) {
  const router = useRouter();
  const form = useActionForm(estimateSchema, saveEstimate, { locale });
  return (
    <form {...form.props}>
      <label>
        Hours
        <input {...form.fieldProps("hours")} />
      </label>
      <p>Example: {new Intl.NumberFormat(locale).format(1.5)}</p>
      <p id={form.errorId("hours")}>{form.fieldError("hours")}</p>
      <p role="alert">{form.rootErrors.join(" ")}</p>
      {form.rootErrors.length > 0 && (
        <button type="button" onClick={() => router.refresh()}>
          Update number format
        </button>
      )}
      <button disabled={form.isPending}>Save</button>
      <p role="status">{form.saved && `Saved ${form.saved.hours}`}</p>
    </form>
  );
}
