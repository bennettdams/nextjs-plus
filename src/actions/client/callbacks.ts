"use client";

import type { ActionResult as Result } from "../index.js";

type Callback<T, Rest extends unknown[] = []> = [T] extends [never]
  ? never
  : (value: T, ...rest: Rest) => unknown;
// useActionForm passes its reset to onSuccess as an extra argument.
export type Callbacks<R extends Result, Rest extends unknown[] = []> = {
  onSuccess?: Callback<Extract<R, { status: "success" }>["data"], Rest>;
  onError?: Callback<Extract<R, { status: "error" }>>;
};

export function hasStatus<R extends Result, S extends Result["status"]>(
  result: R,
  status: S,
): result is Extract<R, { status: S }> {
  return result.status === status;
}

export type Action = (...args: never[]) => Promise<Result>;

// Return the action's own promise type. It carries the schema of a form action.
export function withCallbacks<F extends Action>(
  action: F,
  callbacks?: Callbacks<Awaited<ReturnType<NoInfer<F>>>>,
): (...args: Parameters<F>) => ReturnType<F>;
export function withCallbacks<Args extends unknown[], R extends Result>(
  action: (...args: Args) => Promise<R>,
  callbacks?: Callbacks<R>,
): (...args: Args) => Promise<R> {
  if (!callbacks?.onSuccess && !callbacks?.onError) return action;

  return async (...args) => {
    const result: R = await action(...args);
    if (hasStatus(result, "success")) await callbacks.onSuccess?.(result.data);
    else if (hasStatus(result, "error")) await callbacks.onError?.(result);
    return result;
  };
}
