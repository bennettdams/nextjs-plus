import assert from "node:assert/strict";
import { test, vi } from "vitest";
import { withCallbacks } from "nextjs-plus/actions/client";

const success = { status: "success", data: { id: 7 } };
const failure = { status: "error", issues: [{ path: [], message: "Failed" }] };

test("forwards every argument and returns the original result after the callback", async () => {
  const calls = [];
  const save = vi.fn(async () => success);
  const wrapped = withCallbacks(save, {
    async onSuccess(data) {
      assert.equal(data, success.data);
      await Promise.resolve();
      calls.push("notified");
    },
    onError: assert.fail,
  });
  assert.equal(await wrapped("item", 3), success);
  assert.deepEqual(save.mock.calls, [["item", 3]]);
  assert.deepEqual(calls, ["notified"]);
});

test("each invocation reports its own outcome, even for identical results", async () => {
  const onSuccess = vi.fn();
  const onError = vi.fn();
  const wrapped = withCallbacks(async (result) => result, { onSuccess, onError });
  assert.equal(await wrapped(failure), failure);
  assert.equal(onError.mock.calls[0][0], failure);
  assert.equal(onSuccess.mock.calls.length, 0);
  await wrapped(failure);
  await wrapped(success);
  assert.deepEqual(onError.mock.calls, [[failure], [failure]]);
  assert.deepEqual(onSuccess.mock.calls, [[success.data]]);
});

test("omitted callbacks leave the action and its results alone", async () => {
  const save = async () => failure;
  assert.equal(withCallbacks(save), save);
  assert.equal(withCallbacks(save, {}), save);
  assert.equal(await withCallbacks(save, { onSuccess: assert.fail })(), failure);
});

test("exceptions and rejected promises bypass both callbacks", async () => {
  const error = new Error("offline");
  const callbacks = { onError: assert.fail, onSuccess: assert.fail };
  for (const action of [
    () => {
      throw error;
    },
    () => Promise.reject(error),
  ]) {
    await assert.rejects(withCallbacks(action, callbacks)(), (caught) => caught === error);
  }
});

test("a callback rejection propagates without invoking the other callback", async () => {
  const error = new Error("notification failed");
  const wrapped = withCallbacks(async () => success, {
    onSuccess: () => Promise.reject(error),
    onError: assert.fail,
  });
  await assert.rejects(wrapped(), (caught) => caught === error);
});
