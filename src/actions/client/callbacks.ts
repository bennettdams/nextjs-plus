"use client";

import type { fail, ok } from "../index.js";

export type Result = ReturnType<typeof ok> | ReturnType<typeof fail.root>;
type Callback<T> = [T] extends [never] ? never : (value: T) => unknown;
export type Callbacks<R extends Result> = {
  onSuccess?: Callback<Extract<R, { status: "success" }>["data"]>;
  onError?: Callback<Extract<R, { status: "error" }>>;
};

export function hasStatus<R extends Result, S extends Result["status"]>(
  result: R,
  status: S,
): result is Extract<R, { status: S }> {
  return result.status === status;
}

export function withCallbacks<Args extends unknown[], R extends Result>(
  action: (...args: Args) => Promise<R>,
  callbacks?: NoInfer<Callbacks<R>>,
): (...args: Args) => Promise<R> {
  if (!callbacks?.onSuccess && !callbacks?.onError) return action;

  return async (...args) => {
    const result: R = await action(...args);
    if (hasStatus(result, "success")) await callbacks.onSuccess?.(result.data);
    else if (hasStatus(result, "error")) await callbacks.onError?.(result);
    return result;
  };
}
