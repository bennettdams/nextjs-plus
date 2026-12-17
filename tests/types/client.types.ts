import { expectTypeOf } from "vitest";
import { useSearchParamsState } from "nextjs-plus/search-params/client";
import { defineSearchParams, sp, type InferSearchParams } from "nextjs-plus/search-params";
import { z } from "zod";

const params = defineSearchParams({
  status: sp.string(z.enum(["open", "done"])),
  page: sp.number().default(1),
  labels: sp.list(z.enum(["home", "work"])),
  id: sp.string(z.string().brand<"ID">()),
});

const state = useSearchParamsState(params, { history: "push" });
expectTypeOf(state.values).toEqualTypeOf<InferSearchParams<typeof params>>();
expectTypeOf(state.isPending).toEqualTypeOf<boolean>();
expectTypeOf(state).not.toHaveProperty("flush");
state.set({ status: "open", page: null }, { navigation: "server", debounceMs: 200 });
state.set({ labels: ["work"] as const }, { navigation: "shallow" });
state.set({ id: state.values.id });
state.reset({ unknownKeys: "drop", history: "replace" });
// @ts-expect-error Only the declared choices are valid.
state.set({ status: "all" });
// @ts-expect-error Patches preserve the list item type.
state.set({ labels: ["shop"] });
// @ts-expect-error A raw string is missing the brand.
state.set({ id: "test" });
// @ts-expect-error Undeclared filters aren't writable.
state.set({ sort: "desc" });
// @ts-expect-error Clear with null.
state.set({ page: undefined });
// @ts-expect-error Navigation and history are separate options.
state.reset({ navigation: "push" });

expectTypeOf(state.cancelPending).toEqualTypeOf<() => void>();
state.reset({ navigation: "shallow", selectHistoryState: () => null });
useSearchParamsState(params, {
  selectHistoryState(previous) {
    expectTypeOf(previous).toEqualTypeOf<unknown>();
    return { selected: "todo" };
  },
});
// @ts-expect-error History selectors must return an object or null.
state.set({ status: "done" }, { selectHistoryState: () => 1 });
