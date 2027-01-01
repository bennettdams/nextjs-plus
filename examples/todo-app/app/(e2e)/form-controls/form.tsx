"use client";

import { useRef } from "react";
import { useActionForm } from "nextjs-plus/client";
import { checkBrowser } from "./actions";
import { browserSchema } from "./schema";

export function BrowserForm({ locale }: { locale: string }) {
  const picker = useRef<HTMLInputElement>(null);
  const form = useActionForm(browserSchema, checkBrowser, {
    initialValues: {
      locale: locale === "de-DE" ? locale : "en-US",
      intent: "save",
      hours: "",
      attachment: null,
    },
    submitter: (button) => (button?.value === "preview" ? { intent: "preview" } : {}),
    onSuccess: (_, form) => form.reset(),
    onReset() {
      if (picker.current) picker.current.value = "";
    },
  });
  return (
    <>
      <form {...form.props} id="browser">
        <label>
          Hours
          <input {...form.fieldProps("hours")} />
        </label>
        <p id={form.errorId("hours")}>{form.fieldError("hours")}</p>
        <label>
          Attachment
          <input
            type="file"
            ref={picker}
            onChange={(event) => form.setValue("attachment", event.target.files?.[0] ?? null)}
          />
        </label>
        <p role="alert">{form.rootErrors.join(" ")}</p>
        <button value="save">Save</button>
        <button type="reset">Reset</button>
        <p role="status">{form.saved && JSON.stringify(form.saved)}</p>
      </form>
      <button form="browser" value="preview">
        Preview
      </button>
    </>
  );
}
