"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation.js";
import {
  useCallback,
  useId,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import type { InferSearchParams } from "../index.js";
import { preparePatch, resetQuery, type Search } from "./patch.js";
import * as queue from "./queue.js";
import type { Options } from "./queue.js";

export function useSearchParamsState<D extends Search>(definition: D, defaults: Options = {}) {
  type Patch = Parameters<D["serialize"]>[0];
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const owner = useId();
  const [committed, commit] = useState(0);
  const subscribe = useCallback((notify: () => void) => queue.subscribe({ notify, commit }), []);
  const pending = useSyncExternalStore(
    subscribe,
    () => queue.snapshot(definition),
    () => undefined,
  );
  // The pending and committed snapshots can represent the same query.
  const query = (pending ?? search).toString();
  const values = useMemo(
    () => definition.parse(new URLSearchParams(query)) as InferSearchParams<D>,
    [definition, query],
  );

  useLayoutEffect(() => {
    queue.sync(committed);
  }, [committed, definition, pathname, search]);

  useLayoutEffect(() => () => queue.cancelDraft(definition, owner), [definition, owner]);

  function update(values: Patch | typeof resetQuery, options: Options, delay = 0) {
    const patch = preparePatch(definition, values, options.unknownKeys === "drop");
    queue.update(definition, { patch, owner, options }, router, delay, values === resetQuery);
  }

  return {
    values,
    isPending: !!pending,
    set: (patch: Patch, options: Options & { debounceMs?: number } = {}) => {
      update(patch, { ...defaults, ...options }, options.debounceMs);
    },
    reset: (options?: Options) => {
      update(resetQuery, { ...defaults, ...options });
    },
    cancelPending: queue.cancelPending,
  };
}
