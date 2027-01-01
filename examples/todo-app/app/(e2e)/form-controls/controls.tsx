"use client";

import { fail, ok } from "nextjs-plus";
import { useActionForm } from "nextjs-plus/client";
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { z } from "zod";

const schema = z
  .object({
    id: z.string().min(1, "Missing ID."),
    list: z.enum(["home", "work"]),
    notify: z.boolean(),
    tags: z.array(z.string().min(3, "A tag needs three characters.")),
    due: z.union([z.literal(""), z.iso.date("Enter a valid date.")]),
    note: z.string(),
    title: z.string(),
    days: z.string(),
    start: z.string(),
  })
  .refine((data) => data.list !== "work" || data.notify, {
    path: ["list"],
    message: "Work requires notifications.",
  });

function save(data: z.input<typeof schema>) {
  if (data.title === "Buy milk") return Promise.resolve(fail.fields({ title: ["Taken."] }));
  return Promise.resolve(data.id === "missing" ? fail.fields({ id: ["Unknown ID."] }) : ok(data));
}

const labelSchema = z.object({ label: z.string() });

// React events bubble from a portal to the form that renders it.
function LabelDialog() {
  const form = useActionForm(labelSchema, ({ label }) => Promise.resolve(ok(label)), {
    initialValues: { label: "" },
  });
  return createPortal(
    <form {...form.props} aria-label="New label">
      <label>
        Label
        <input {...form.fieldProps("label")} />
      </label>
      <button>Add label</button>
      <button type="reset">Reset label</button>
      <p role="status">{form.saved && `Added ${form.saved}`}</p>
    </form>,
    document.body,
  );
}

export function Controls() {
  const [events, setEvents] = useState<string[]>([]);
  const [dialog, setDialog] = useState(false);
  const finishError = useRef<() => void>(null);
  function record(event: string) {
    setEvents((previous) => [...previous, event]);
  }
  const form = useActionForm(schema, save, {
    initialValues: {
      id: "42",
      list: "home",
      notify: false,
      tags: [],
      due: "",
      note: "",
      title: "",
      days: "",
      start: "",
    },
    onSuccess(_, saved) {
      record("success");
      form.setValue("notify", true);
      saved.reset();
    },
    onError(failure) {
      record("error");
      if (failure.issues.some((issue) => issue.path[0] === "title")) {
        form.setValue("title", "");
        return new Promise<void>((resolve) => {
          finishError.current = resolve;
        });
      }
    },
    onReset: () => record("reset"),
  });
  const listName = "list";
  const note = form.fieldProps("note");
  return (
    <form {...form.props} aria-label="Controls">
      {schema.shape.list.options.map((list) => (
        <label key={list}>
          <input
            type="radio"
            name={listName}
            value={list}
            checked={form.values.list === list}
            {...form.aria("list")}
            onChange={() => form.setValue("list", list)}
          />
          {list}
        </label>
      ))}
      <p style={{ minHeight: "1.5em" }} id={form.errorId("list")}>
        {form.fieldError("list")}
      </p>
      <label>
        Notify
        <input
          type="checkbox"
          checked={form.values.notify}
          onChange={(event) => form.setValue("notify", event.target.checked)}
        />
      </label>
      <label>
        Tags
        <select
          multiple
          {...form.aria("tags")}
          value={form.values.tags}
          onChange={(event) =>
            form.setValue(
              "tags",
              Array.from(event.currentTarget.selectedOptions, (option) => option.value),
            )
          }
        >
          <option>red</option>
          <option>blue</option>
          <option>ab</option>
        </select>
      </label>
      <p id={form.errorId("tags")} style={{ minHeight: "1.5em" }}>
        {form.fieldError("tags")}
      </p>
      <label>
        Due date
        <input {...form.fieldProps("due")} />
      </label>
      <p style={{ minHeight: "1.5em" }} id={form.errorId("due")}>
        {form.fieldError("due")}
      </p>
      <label>
        Days
        <input type="number" {...form.fieldProps("days")} />
      </label>
      <button type="button" onClick={() => form.setValue("days", "")}>
        Clear days
      </button>
      <p style={{ minHeight: "1.5em" }} id={form.errorId("days")}>
        {form.fieldError("days")}
      </p>
      <label>
        Start
        <input type="date" {...form.fieldProps("start")} />
      </label>
      <p style={{ minHeight: "1.5em" }} id={form.errorId("start")}>
        {form.fieldError("start")}
      </p>
      <label>
        Note
        <textarea
          {...note}
          onChange={(event) => {
            if (!event.currentTarget.value.includes("#")) note.onChange(event);
          }}
        />
      </label>
      <label>
        Title
        <input {...form.fieldProps("title")} readOnly={form.isPending} />
      </label>
      <p style={{ minHeight: "1.5em" }} id={form.errorId("title")}>
        {form.fieldError("title")}
      </p>
      <button
        type="button"
        onClick={() => {
          form.setValue("note", "Milk\r\nBread");
          form.setValue("title", "Milk\r\nBread");
        }}
      >
        Load note
      </button>
      <button type="button" onClick={() => setDialog(true)}>
        New label
      </button>
      {dialog && <LabelDialog />}
      <button
        type="button"
        onClick={(event) => {
          form.setValue("notify", true);
          form.setValue("note", (note) => note + "!");
          event.currentTarget.form?.requestSubmit();
        }}
      >
        Save reminder
      </button>
      <button type="button" onClick={() => form.setValue("id", "")}>
        Clear ID
      </button>
      <button type="button" onClick={() => form.setValue("id", "missing")}>
        Unknown ID
      </button>
      <button type="button" onClick={form.reset}>
        Reset controls
      </button>
      <button>Submit controls</button>
      <button type="button" onClick={() => finishError.current?.()}>
        Finish error callback
      </button>
      <p role="alert">{form.rootErrors.join(" ")}</p>
      <p>{events.join(" → ")}</p>
      <pre>{JSON.stringify(form.saved)}</pre>
    </form>
  );
}

const previewSchema = z.object({ size: z.string(), count: z.string(), intent: z.string() });

function PreviewForm() {
  const form = useActionForm(previewSchema, (data) => Promise.resolve(ok(data)), {
    initialValues: { size: "small", count: "", intent: "save" },
    submitter: (button) => ({ intent: button?.value ?? "save" }),
  });
  return (
    <form {...form.props}>
      {["small", "large"].map((size) => (
        <label key={size}>
          <input
            type="radio"
            {...form.fieldProps("size")}
            value={size}
            checked={form.values.size === size}
          />
          {size}
        </label>
      ))}
      <label>
        Count
        <input type="number" {...form.fieldProps("count")} />
      </label>
      <button value="preview">Preview</button>
      <p id={form.errorId("count")}>{form.fieldError("count")}</p>
      <pre>{JSON.stringify(form.saved)}</pre>
    </form>
  );
}

export function PreviewFrame() {
  const [body, setBody] = useState<HTMLElement | null>(null);
  return (
    <>
      <iframe title="Preview" ref={(frame) => setBody(frame?.contentDocument?.body ?? null)} />
      {body && createPortal(<PreviewForm />, body)}
    </>
  );
}

// Simulate a refresh that finishes after the success callback returns.
const editorSchema = z.object({ title: z.string(), intent: z.enum(["save", "preview"]) });

function Editor({ title }: { title: string }) {
  const delayed = useRef<() => void>(null);
  const form = useActionForm(editorSchema, (data) => Promise.resolve(ok(data)), {
    initialValues: { title, intent: "save" },
    submitter: (button) => (button?.value === "preview" ? { intent: "preview" } : {}),
    onSuccess(data, saved) {
      if (data.intent === "save")
        delayed.current = () => saved.reset({ ...data, title: data.title.trim() });
    },
  });
  return (
    <form {...form.props} aria-label="Editor">
      <label>
        Draft
        <input {...form.fieldProps("title")} />
      </label>
      <button>Save draft</button>
      <button value="preview">Preview draft</button>
      <button type="button" onClick={() => delayed.current?.()}>
        Finish refresh
      </button>
      <button type="reset">Reset draft</button>
      <p>{form.result?.status === "success" && form.result.data.intent}</p>
    </form>
  );
}

export function VersionedEditor() {
  const [version, setVersion] = useState(1);
  return (
    <>
      <button type="button" onClick={() => setVersion(2)}>
        Load new version
      </button>
      <Editor key={version} title={version === 1 ? "Buy milk" : "Buy oat milk"} />
    </>
  );
}
