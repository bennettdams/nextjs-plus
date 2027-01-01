"use client";

import { useActionForm } from "nextjs-plus/client";
import { refreshLocale, saveEstimate } from "./actions";
import { estimateSchema, type Locale } from "./schema";

export function EstimateForm({ locale }: { locale: Locale }) {
  const form = useActionForm(estimateSchema, saveEstimate, {
    initialValues: { locale, hours: "" },
    onSuccess: (saved, form) => form.reset({ locale: saved.locale, hours: "" }),
  });
  return (
    <form {...form.props}>
      <label>
        Hours
        <input {...form.fieldProps("hours")} />
      </label>
      <p>Example: {new Intl.NumberFormat(form.values.locale).format(1.5)}</p>
      <p id={form.errorId("hours")}>{form.fieldError("hours")}</p>
      <p role="alert">{form.rootErrors.join(" ")}</p>
      {form.rootErrors.length > 0 && (
        <button
          type="button"
          onClick={() => void refreshLocale().then((next) => form.setValue("locale", next))}
        >
          Update number format
        </button>
      )}
      <button disabled={form.isPending}>Save</button>
      <p role="status">{form.saved && `Saved ${form.saved.hours}`}</p>
    </form>
  );
}
