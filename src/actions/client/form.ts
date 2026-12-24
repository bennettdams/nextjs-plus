"use client";

import {
  startTransition,
  useActionState,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type SyntheticEvent,
} from "react";
import type { z } from "zod";
import {
  decodeFormData,
  formFields,
  type Options as FormDataOptions,
} from "../../form-data/decode.js";
import { hasStatus, withCallbacks, type Callbacks, type Result } from "./callbacks.js";
import { formErrors } from "./errors.js";

type Options<S extends z.ZodObject, R extends Result> = Callbacks<R> &
  Pick<FormDataOptions<S>, "locale" | "nativeNumbers"> & {
    permalink?: string;
    extra?: never;
  };

type Saved<R extends Result> = R extends { status: "success"; data: infer T }
  ? T | undefined
  : undefined;

function emptyFeedback(issues: z.core.$ZodIssue[] = []) {
  return {
    touched: new Set<string>(),
    changed: new Set<string>(),
    issues,
    showResult: false,
  };
}

export function useActionForm<S extends z.ZodObject, R extends Result>(
  schema: S,
  action: (previous: NoInfer<R> | null, form: FormData) => Promise<R>,
  options: NoInfer<Options<S, R>> = {},
) {
  const fields = formFields(schema);
  type Name = `${keyof typeof fields & (string | number)}`;
  const id = useId();
  const ref = useRef<HTMLFormElement>(null);
  const submission = useRef<"pending" | "edited" | null>(null);
  const [feedback, setFeedback] = useState(() => ({ ...emptyFeedback(), showResult: true }));

  // The server needs the original Server Function to emit a native POST.
  const submit = typeof window === "undefined" ? action : withCallbacks(action, options);
  const [state, dispatch, isPending] = useActionState<R | null, FormData>(
    submit,
    null,
    options.permalink,
  );
  // Reset hides feedback without discarding the last successful data.
  type Success = Extract<R, { status: "success" }>;
  const [previousSuccess, setPreviousSuccess] = useState<Success>();
  const success = state && hasStatus<R, "success">(state, "success") ? state : undefined;
  const saved = (success ?? previousSuccess)?.data as Saved<R>;
  const result = feedback.showResult && !isPending ? state : null;
  const server = formErrors(
    fields,
    result?.status === "error" ? result.issues : [],
    feedback.changed,
  );
  const local = formErrors(fields, feedback.issues);

  function reset() {
    if (ref.current) HTMLFormElement.prototype.reset.call(ref.current);
  }

  // Wait for React to commit the saved defaults. Keep any newer edits.
  useLayoutEffect(() => {
    if (isPending || !submission.current) return;
    if (result?.status === "success" && submission.current === "pending" && !feedback.changed.size)
      reset();
    submission.current = null;
  }, [isPending, result, feedback.changed]);

  function validate(form: HTMLFormElement, data: FormData) {
    const { locale, nativeNumbers } = options;
    const { input, issues: decoding } = decodeFormData(schema, data, {
      ...(locale !== undefined && { locale }),
      ...(nativeNumbers && { nativeNumbers }),
    });
    // A decoding error in one field must not hide Zod messages in the others.
    const parsed = schema.safeParse(input);
    const issues = parsed.success ? decoding : [...parsed.error.issues, ...decoding];

    // Browsers submit incomplete numbers as empty strings. A nullable schema
    // can accept that as a deliberate clear. Only fall back to the browser
    // message if validation has no explanation for this field.
    // Include controls linked by form ID even if a field is named "elements".
    const controls = Reflect.get(HTMLFormElement.prototype, "elements", form);
    for (const control of controls) {
      if (
        !(control instanceof HTMLInputElement) ||
        !control.willValidate ||
        !control.validity.badInput
      )
        continue;
      const { name } = control;
      if (!Object.hasOwn(fields, name)) continue;
      if (!issues.some((issue) => issue.path[0] === name)) {
        issues.push({ code: "custom", path: [name], message: control.validationMessage });
      }
    }
    return issues;
  }

  function onSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submission.current) return;
    const submitter = event.nativeEvent instanceof SubmitEvent ? event.nativeEvent.submitter : null;
    const data = new FormData(event.currentTarget, submitter);
    const issues = validate(event.currentTarget, data);
    setFeedback({
      ...emptyFeedback(issues),
      touched: new Set(issues.length ? Object.keys(fields) : []),
      showResult: !issues.length,
    });
    if (issues.length) return;
    // The next result can replace React's current success with a failure.
    if (success) setPreviousSuccess(success);
    // Keep the uncontrolled DOM values intact when an action returns a failure.
    submission.current = "pending";
    startTransition(() => dispatch(data));
  }

  function fieldErrors(name: Name) {
    const messages = feedback.touched.has(name) ? local.fields.get(name) : undefined;
    const returned = server.fields.get(name);
    return messages && returned
      ? [...new Set([...messages, ...returned])]
      : (messages ?? returned ?? []);
  }

  function update(event: SyntheticEvent<HTMLFormElement>, blur: boolean) {
    const target = event.target;
    if (!(
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement
    ))
      return;
    const name = target.name;
    if (!Object.hasOwn(fields, name)) return;
    // A different field may fix a cross-field refinement.
    const touch = blur || server.fields.has(name);
    const check =
      touch || local.root.length > 0 || [...feedback.touched].some((key) => local.fields.has(key));
    if (!check && !isPending && !result) return;
    const issues = check
      ? validate(event.currentTarget, new FormData(event.currentTarget))
      : feedback.issues;
    setFeedback((previous) => ({
      ...previous,
      issues,
      touched: touch ? new Set(previous.touched).add(name) : previous.touched,
      changed: blur ? previous.changed : new Set(previous.changed).add(name),
    }));
  }

  function errorId(name: Name) {
    return `${id}-error-${encodeURIComponent(name)}`;
  }

  return {
    props: {
      ref,
      action: dispatch,
      // Let Zod report required and other constraints before browser feedback.
      noValidate: true,
      onSubmit,
      onReset() {
        // Keep the result when the hook resets controls after success.
        if (!submission.current || isPending) setFeedback(emptyFeedback());
      },
      onInputCapture() {
        // Reset affects every control, even those outside React or the schema.
        if (submission.current) submission.current = "edited";
      },
      onBlur: (event: SyntheticEvent<HTMLFormElement>) => update(event, true),
      // Clearing an incomplete number leaves value === "", so React may skip onChange.
      onInput(event: SyntheticEvent<HTMLFormElement>) {
        if (event.target instanceof HTMLInputElement && event.target.type === "number")
          update(event, false);
      },
      onChange(event: SyntheticEvent<HTMLFormElement>) {
        if (!(event.target instanceof HTMLInputElement && event.target.type === "number"))
          update(event, false);
      },
    },
    fields,
    isPending,
    result,
    saved,
    reset,
    rootErrors: [...local.root, ...server.root],
    errorId,
    fieldErrors,
    fieldError: (name: Name) => fieldErrors(name)[0],
    fieldProps<K extends Name>(name: K, props: { "aria-describedby"?: string } = {}) {
      const invalid = fieldErrors(name).length > 0;
      const help = props["aria-describedby"];
      return {
        name,
        "aria-invalid": invalid,
        "aria-describedby": invalid ? [help, errorId(name)].filter(Boolean).join(" ") : help,
      };
    },
  };
}
