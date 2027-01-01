"use client";

import {
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
  type ChangeEvent,
  type SyntheticEvent,
} from "react";
import type { z } from "zod";
import type { FormAction } from "../form.js";
import type { ActionResult as Result } from "../index.js";
import type { DraftSchema, DraftKey, Field, RowKeys, TextKey } from "../paths.js";
import { hasStatus, type Action, type Callbacks } from "./callbacks.js";
import { errorFallbacks, messagesFor, pathKey, type Path } from "./draft.js";
import {
  afterSuccess,
  edit,
  initialState,
  observe,
  prepareSubmission,
  resetAfterSuccess,
  touch,
  type State,
  type Submission,
} from "./state.js";
import { errorId, focusFirstError, formDocument } from "./focus.js";
import {
  clearUnfinished,
  displays,
  isBound,
  mismatches,
  prefilledValues,
  unfinishedInputs,
} from "./bindings.js";

const subscribe = () => () => {};

type Success<R extends Result> = Extract<R, { status: "success" }>["data"];
type SavedForm<D> = { reset: (values?: D) => void };
type Options<D, R extends Result> = Callbacks<R, [form: SavedForm<D>]> & {
  initialValues: D;
  rowKey?: RowKeys<D>;
  submitter?: (button: HTMLButtonElement | HTMLInputElement | null) => Partial<D>;
  onReset?: () => void;
  guard?: never;
};

export function useActionForm<S extends DraftSchema, R extends Result>(
  schema: S,
  action: FormAction<NoInfer<z.input<S>>, NoInfer<z.output<S>>, R>,
  options: NoInfer<Options<z.input<S>, R>>,
) {
  type D = z.input<S>;
  type Name = Field<D>;
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  const [isPending, startTransition] = useTransition();
  const lastSubmission = useRef<Submission | null>(null);
  const defaults = useRef(options.initialValues);
  const focus = useRef<(() => boolean) | null>(null);
  const inCallback = useRef(false);
  const [result, setResult] = useState<R | null>(null);
  const [saved, setSaved] = useState<Success<R>>();
  const [state, setState] = useState(() => initialState<D>(options.initialValues, options.rowKey));
  // React can batch several edits and a submit before committing the inputs.
  const latest = useRef(state);
  const pendingInput = useRef<{
    control: HTMLInputElement | HTMLTextAreaElement;
    value: string;
  } | null>(null);
  const { values } = state;
  const rendered = useRef(values);
  const issues = useMemo(() => [...state.stale, ...state.server, ...state.local], [state]);
  const [fallbacks, setFallbacks] = useState(() => new Map<string, string>());
  const messages = messagesFor(issues, fallbacks);

  // Firefox restores typed text after a reload, before React takes over. Keep
  // it in the draft. React then renders again, which resets custom bindings to
  // the draft, so the form never shows a value that it wouldn't submit.
  const hydrating = useSyncExternalStore(
    subscribe,
    () => false,
    () => true,
  );
  useLayoutEffect(() => {
    if (!hydrating || !form.current) return;
    let next = latest.current;
    for (const [name, value] of prefilledValues(form.current, id, next.values))
      next = edit(next, schema, name as DraftKey<D>, value as D[DraftKey<D>], options.rowKey);
    commit(next);
  });

  // The committed error elements can change independently of the issues.
  useLayoutEffect(() => {
    rendered.current = values;
    if (!form.current) return;
    const document = formDocument(form.current);
    const next = errorFallbacks(issues, (key) => !!document.getElementById(errorId(id, key)));
    if (
      next.size !== fallbacks.size ||
      [...next].some(([key, target]) => fallbacks.get(key) !== target)
    ) {
      setFallbacks(next);
      return;
    }
    // The app can disable or lock its controls until the save has finished.
    if (focus.current && !isPending) {
      const shouldFocus = focus.current;
      focus.current = null;
      if (!shouldFocus()) return;
      focusFirstError(
        document,
        id,
        [...messages.keys()].filter((key) => key !== "[]"),
      );
    }
  }, [fallbacks, id, isPending, issues, messages, values]);

  function commit(next: State<D>) {
    latest.current = next;
    setState(next);
  }

  // Catch silent edits before another controlled input can trigger a render
  // that overwrites them. Only an explicit edit or reset clears the warning.
  function readDraft(editing?: string) {
    let current = latest.current;
    if (!form.current) return current;
    // A widget can submit or edit another field in the same event. Only
    // accept the announced value if React hasn't handled or rejected it.
    const pending = pendingInput.current;
    pendingInput.current = null;
    if (pending) {
      const { control, value } = pending;
      const name = control.name as DraftKey<D>;
      if (
        name !== editing &&
        control.isConnected &&
        control.value === value &&
        !displays(control, current.values[name])
      ) {
        current = edit(current, schema, name, value as D[typeof name], options.rowKey);
      }
    }
    const stale = mismatches(form.current, id, rendered.current, current, editing);
    return observe(current, schema, stale, unfinishedInputs(form.current, id));
  }

  function change<K extends DraftKey<D>>(name: K, update: D[K] | ((previous: D[K]) => D[K])) {
    const source = inCallback.current ? "callback" : "edit";
    if (lastSubmission.current && source === "edit") lastSubmission.current.edited = true;
    commit(edit(readDraft(name), schema, name, update, options.rowKey, source));
  }

  function setValue<K extends DraftKey<D>>(name: K, update: D[K] | ((previous: D[K]) => D[K])) {
    if (form.current) clearUnfinished(form.current, id, name);
    change(name, update);
  }

  // Only synchronous writes belong to the callback. While it awaits a promise
  // the user can edit the form, including through a custom control's setValue.
  function runCallback(callback: () => unknown) {
    inCallback.current = true;
    try {
      return callback();
    } finally {
      inCallback.current = false;
    }
  }

  function blur(path: Path) {
    commit(touch(readDraft(), schema, path));
  }

  function restoreDefaults() {
    pendingInput.current = null;
    if (form.current) clearUnfinished(form.current, id);
    commit(initialState<D>(defaults.current, options.rowKey));
    options.onReset?.();
  }

  function reset() {
    if (lastSubmission.current) lastSubmission.current.reset = true;
    setResult(null);
    restoreDefaults();
  }

  function onSubmit(event: SyntheticEvent<HTMLFormElement>) {
    // React events also bubble here from a form in a portal, such as a dialog.
    if (event.target !== event.currentTarget) return;
    event.preventDefault();
    if (lastSubmission.current?.pending) return;
    lastSubmission.current = null;
    const button = (event.nativeEvent as SubmitEvent).submitter;
    const submitter = button?.matches("button, input")
      ? (button as HTMLButtonElement | HTMLInputElement)
      : null;
    const attempt = prepareSubmission(
      readDraft(),
      schema,
      options.submitter?.(submitter),
      options.rowKey,
    );
    setResult(null);
    commit(attempt.state);
    if (attempt.blocked) {
      focus.current = () => true;
      return;
    }
    const document = formDocument(event.currentTarget);
    const active = document.activeElement;
    const submission = { pending: true, edited: false, reset: false };
    lastSubmission.current = submission;
    startTransition(async () => {
      try {
        // Send the input snapshot. Sending parsed output could transform it twice.
        const returned = await action(attempt.payload);
        if (hasStatus<R, "success">(returned, "success")) {
          const data = returned.data as Success<R>;
          const previous = defaults.current;
          // Without a reset, the submitted draft becomes the new default.
          defaults.current = attempt.state.values;
          commit(afterSuccess(readDraft(), submission));
          setSaved(() => data);
          await runCallback(() =>
            options.onSuccess?.(data, {
              reset(values = previous) {
                const mode = resetAfterSuccess(submission, lastSubmission.current, readDraft());
                if (mode === "ignore") return;
                defaults.current = values;
                if (mode === "reset") restoreDefaults();
              },
            }),
          );
          if (submission.reset) return;
          setResult(returned);
          commit(readDraft());
        } else if (hasStatus<R, "error">(returned, "error")) {
          if (!submission.reset) {
            setResult(returned);
            commit(attempt.reject(readDraft(), returned.issues));
            // Check again when controls unlock. The user can move on while
            // onError awaits, or disabling the submit button can blur it.
            focus.current = () => {
              const focused = document.activeElement;
              return (
                !submission.edited &&
                !submission.reset &&
                (!focused || focused === active || focused.contains(form.current))
              );
            };
          }
          await runCallback(() => options.onError?.(returned));
        }
      } finally {
        submission.pending = false;
      }
    });
  }

  function fieldErrors(name: Name) {
    return messages.get(pathKey(name)) ?? [];
  }
  function aria(name: Name, props: { "aria-describedby"?: string } = {}) {
    const key = pathKey(name);
    const target = fallbacks.get(key);
    const invalid = !!fieldErrors(name).length;
    const help = props["aria-describedby"];
    return {
      "aria-invalid": invalid,
      "aria-describedby": invalid
        ? [help, errorId(id, target && target !== "[]" ? target : key)].filter(Boolean).join(" ")
        : help,
      onBlur: () => blur(typeof name === "string" ? [name] : name),
    };
  }
  return {
    props: {
      ref: form,
      noValidate: true,
      // A submit before hydration must not put the values into the URL.
      method: "post",
      onSubmit,
      onInput({ target }: SyntheticEvent<HTMLFormElement>) {
        if (!isBound(target, id)) return;
        if (lastSubmission.current) lastSubmission.current.edited = true;
        const name = target.name as DraftKey<D>;
        // React skips onChange for unfinished input and when a widget writes
        // .value before dispatching input. Let React run onChange and restore
        // any text the app rejected before accepting a widget's edit.
        const current = readDraft(name);
        commit(current);
        const value = target.value;
        if (value === current.values[name]) return;
        const pending = { control: target, value };
        pendingInput.current = pending;
        queueMicrotask(() => {
          if (pendingInput.current === pending) commit(readDraft());
        });
      },
      onReset(event: SyntheticEvent<HTMLFormElement>) {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        reset();
      },
    },
    values,
    setValue,
    reset,
    aria,
    fieldErrors,
    isPending,
    result,
    saved,
    fieldError: (name: Name) => fieldErrors(name)[0],
    errorId: (name: Name) => errorId(id, pathKey(name)),
    rootErrors: messages.get("[]") ?? [],
    fieldProps<K extends TextKey<D>>(name: K, props?: { "aria-describedby"?: string }) {
      return {
        ...aria(name, props),
        name,
        "data-action-form": id,
        value: values[name] as string,
        onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
          change(name, event.currentTarget.value as D[K]),
      };
    },
  };
}

export type ActionForm<S extends DraftSchema, A extends Action> = ReturnType<
  typeof useActionForm<S, Awaited<ReturnType<A>>>
>;
