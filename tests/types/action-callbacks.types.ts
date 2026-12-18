import { expectTypeOf } from "vitest";
import { useActionState } from "react";
import { fail, ok } from "nextjs-plus/actions";
import { withCallbacks } from "nextjs-plus/actions/client";

const saved = ok({ intent: "complete" as const, id: 1 });
const rejected = { ...fail.root("Cannot save"), retry: true };
type Result = typeof saved | typeof rejected;
declare function save(previous: Result | null, form: FormData): Promise<Result>;

export const wrapped = withCallbacks(save, {
  onSuccess(data) {
    expectTypeOf(data).toEqualTypeOf<typeof saved.data>();
    // @ts-expect-error This callback receives only the data.
    void data.status;
  },
  onError(error) {
    expectTypeOf(error).toEqualTypeOf<typeof rejected>();
    expectTypeOf(error.issues[0].message).toEqualTypeOf<string>();
    // @ts-expect-error Failure has no success data.
    void error.data;
  },
});
expectTypeOf(wrapped).toEqualTypeOf<typeof save>();
expectTypeOf(wrapped(saved, new FormData())).toEqualTypeOf<Promise<Result>>();
const [state, dispatch] = useActionState(wrapped, null);
expectTypeOf(state).toEqualTypeOf<Result | null>();
expectTypeOf(dispatch).toEqualTypeOf<(payload: FormData) => void>();
// @ts-expect-error The original payload type is required.
void wrapped(null, "wrong");
// @ts-expect-error Callback annotations cannot change the action's success data.
withCallbacks(save, { onSuccess: (data: { id: string }) => data.id });

declare function rate(id: string, value: number): Promise<ReturnType<typeof ok<number>>>;
const rateWithNotice = withCallbacks(rate, {
  onSuccess(value) {
    expectTypeOf(value).toEqualTypeOf<number>();
  },
  // @ts-expect-error A success-only action cannot return a failure.
  onError: () => undefined,
});
expectTypeOf(rateWithNotice).toEqualTypeOf<typeof rate>();
withCallbacks(() => Promise.resolve(rejected), {
  // @ts-expect-error A failure-only action cannot return data.
  onSuccess: () => undefined,
});
// @ts-expect-error Expected an action result, not an arbitrary response.
withCallbacks(() => Promise.resolve({ saved: true }), {});
