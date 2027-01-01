import assert from "node:assert/strict";
import { test } from "vitest";
import { z } from "zod";
import {
  afterSuccess,
  edit,
  initialState,
  observe,
  prepareSubmission,
  resetAfterSuccess,
  touch,
} from "../../src/actions/client/state.ts";
import {
  currentIssues,
  errorFallbacks,
  messagesFor,
  movePath,
  pathKey,
  snapshot,
} from "../../src/actions/client/draft.ts";

const keys = { todos: (row) => row.id };
const first = { id: "42", details: { title: "Buy milk" }, note: "" };
const second = { id: "43", details: { title: "Buy bread" }, note: "" };
const start = snapshot({ todos: [first, second] }, keys);
const path = ["todos", 1, "details", "title"];
const issues = [{ path, message: "Taken" }];
const changed = (...todos) => snapshot({ todos }, keys, start);

test("field paths do not collide with literal dots or string indexes", () => {
  const messages = messagesFor([
    ...issues,
    ...issues,
    { path, message: "Too short" },
    { path: ["todos.1.details.title"], message: "Literal" },
  ]);
  assert.deepEqual(messages.get(pathKey(path)), ["Taken", "Too short"]);
  assert.deepEqual(messages.get(pathKey("todos.1.details.title")), ["Literal"]);
  assert.equal(messages.get(pathKey(["todos", "1", "details", "title"])), undefined);
});

test("reordered rows keep touched fields and conflicts on the same todo", () => {
  const next = changed({ ...second, note: "today" }, first);
  const moved = ["todos", 0, "details", "title"];
  assert.deepEqual(movePath(path, start.rows, next.rows), moved);
  assert.deepEqual(currentIssues(issues, start, next), [{ path: moved, message: "Taken" }]);
  assert.deepEqual(
    currentIssues(issues, start, changed({ ...second, details: { title: "Buy oats" } })),
    [],
  );
  assert.deepEqual(currentIssues(issues, start, changed(first)), []);
  const root = [{ path: [], message: "Denied" }];
  assert.deepEqual(currentIssues(root, start, changed()), root);
});

test("reusing a removed key cannot revive a late conflict", () => {
  const without = changed(first);
  const again = snapshot({ todos: [first, second] }, keys, without);
  assert.deepEqual(currentIssues(issues, start, again), []);
  assert.equal(movePath(path, start.rows, again.rows), undefined);
});

test("callback edits keep server errors with surviving rows until the user edits", () => {
  const schema = z.object({ todos: z.array(z.unknown()) });
  const failed = { ...initialState(start.values, keys), server: issues };
  const cleared = { ...second, details: { title: "" } };
  const moved = edit(failed, schema, "todos", [cleared, first], keys, "callback");
  assert.deepEqual(moved.server, [{ path: ["todos", 0, "details", "title"], message: "Taken" }]);
  assert.deepEqual(edit(moved, schema, "todos", [first], keys, "callback").server, []);
  assert.deepEqual(edit(moved, schema, "todos", [second, first], keys).server, []);
});

test("invalid or duplicate row keys are rejected", () => {
  assert.throws(() => changed(second, { ...second }), /Duplicate row key/);
  assert.throws(() => changed({ id: undefined }), /Invalid row key/);
});

test("unrelated changes preserve row identities and omitted fields differ from explicit clears", () => {
  const next = snapshot({ ...start.values, due: null }, keys, start);
  assert.equal(next.rows.get("todos"), start.rows.get("todos"));
  assert.equal(next.values.todos[0], first);
  assert.deepEqual(currentIssues([{ path: ["due"], message: "Missing" }], start, next), []);
});

const schema = z.object({
  intent: z.enum(["save", "preview"]),
  title: z.string().min(1, "Required"),
});
const draft = { intent: "save", title: "Buy milk" };

test("a button overrides only its own payload, even when the draft stays open", () => {
  const before = initialState(draft);
  const preview = prepareSubmission(before, schema, { intent: "preview" });
  assert.equal(preview.blocked, false);
  assert.equal(preview.payload.intent, "preview");
  assert.equal(preview.state.values, draft);
  assert.equal(prepareSubmission(preview.state, schema, {}).payload.intent, "save");

  const invalid = prepareSubmission(before, schema, { title: "" });
  assert.equal(invalid.blocked, true);
  assert.deepEqual(invalid.state.local, [{ path: ["title"], message: "Required" }]);
  assert.equal(invalid.state.values, draft);
  assert.equal(prepareSubmission(invalid.state, schema).blocked, false);
});

test("a failed preview keeps its error without changing the next save", () => {
  const preview = prepareSubmission(initialState(draft), schema, { intent: "preview" });
  const changed = edit(preview.state, schema, "title", () => "Buy oat milk");
  const unavailable = { path: ["intent"], message: "Preview unavailable" };
  const failed = preview.reject(changed, [unavailable, { path: ["title"], message: "Taken" }]);
  assert.deepEqual(failed.server, [unavailable]);
  assert.deepEqual(failed.values, { intent: "save", title: "Buy oat milk" });
  const retry = prepareSubmission(failed, schema);
  assert.deepEqual(retry.state.server, []);
  assert.equal(retry.payload.intent, "save");
});

test("submitting selected rows maps errors to the editable list", () => {
  const batch = z.object({ todos: z.array(z.object({ note: z.string().min(1, "Required") })) });
  const before = initialState({ todos: [first, second] }, keys);
  const selected = prepareSubmission(before, batch, { todos: [second] }, keys);
  assert.deepEqual(selected.state.local, [{ path: ["todos", 1, "note"], message: "Required" }]);
  const valid = prepareSubmission(before, batch, { todos: [{ ...second, note: "today" }] }, keys);
  const conflict = { path: ["todos", 0, "details", "title"], message: "Taken" };
  assert.deepEqual(valid.reject(valid.state, [conflict]).server, issues);
  const removed = edit(valid.state, batch, "todos", [first], keys);
  assert.deepEqual(valid.reject(removed, [conflict]).server, []);
});

test("blur shows only touched fields and a silent edit blocks retries until corrected", () => {
  const stale = [{ path: ["title"], message: "Re-enter it" }];
  const before = { ...initialState(draft), stale };
  const blurred = touch(before, schema, ["title"]);
  const changed = edit(blurred, schema, "intent", "preview");
  assert.equal(prepareSubmission(changed, schema).blocked, true);
  const cleared = edit(changed, schema, "title", "");
  assert.deepEqual(cleared.stale, []);
  assert.deepEqual(cleared.local, [{ path: ["title"], message: "Required" }]);
  const fixed = edit(cleared, schema, "title", (title) => title + "Buy bread");
  assert.equal(prepareSubmission(fixed, schema).blocked, false);
});

test("unfinished browser input blocks an empty value until it is cleared or replaced", () => {
  const schema = z.object({ days: z.string(), hours: z.string().min(1, "Enter hours.") });
  const unfinished = [
    { path: ["days"], message: "Enter a number." },
    { path: ["hours"], message: "Enter a number." },
  ];
  const before = initialState({ days: "", hours: "" });
  const typing = observe(before, schema, before.stale, unfinished);
  assert.deepEqual(typing.local, []);
  assert.equal(observe(typing, schema, typing.stale, [...unfinished]), typing);

  // The schema's own message takes priority.
  const submitted = prepareSubmission(typing, schema);
  assert.equal(submitted.blocked, true);
  assert.deepEqual(submitted.state.local, [
    { path: ["hours"], message: "Enter hours." },
    unfinished[0],
  ]);
  const replaced = edit(submitted.state, schema, "days", "5");
  assert.deepEqual(replaced.local, [{ path: ["hours"], message: "Enter hours." }]);
  const cleared = observe(edit(replaced, schema, "hours", "1"), schema, [], []);
  assert.equal(prepareSubmission(cleared, schema).blocked, false);
});

test("nested issues prefer their own message, then the nearest parent, then the summary", () => {
  const row = pathKey(["todos", 1]);
  const title = pathKey(path);
  const list = pathKey("todos");
  for (const [mounted, expected] of [
    [[list, row, title], title],
    [[list, row], row],
    [[list], list],
    [[], "[]"],
  ]) {
    const targets = errorFallbacks(issues, (key) => mounted.includes(key));
    const messages = messagesFor(issues, targets);
    assert.deepEqual(messages.get(expected), ["Taken"]);
    assert.deepEqual(messages.get(title), ["Taken"]);
    assert.equal(messages.has("[]"), expected === "[]");
    assert.equal(messages.has(list), expected === list);
  }
});

test("blurring a group reveals errors under that path only", () => {
  const formSchema = z.object({
    details: z.object({ title: z.string().min(1, "Required") }),
    detail: z.string().min(1),
  });
  const state = initialState({ details: { title: "" }, detail: "" });
  const blurred = touch(state, formSchema, ["details"]);
  assert.deepEqual(blurred.local, [{ path: ["details", "title"], message: "Required" }]);
  assert.deepEqual(edit(blurred, formSchema, "details", { title: "Milk" }).local, []);
});

test("a callback reset can only update the most recent submission", () => {
  const state = prepareSubmission(initialState(draft), schema).state;
  const saved = { pending: false, edited: false, reset: false };
  assert.deepEqual(afterSuccess(state, saved).touched, []);
  assert.equal(resetAfterSuccess(saved, saved, state), "reset");
  assert.equal(resetAfterSuccess(saved, { ...saved }, state), "ignore");
  assert.equal(resetAfterSuccess(saved, null, state), "ignore");
  for (const changed of [
    { ...saved, edited: true },
    { ...saved, reset: true },
  ]) {
    assert.equal(afterSuccess(state, changed), state);
    assert.equal(resetAfterSuccess(changed, changed, state), "defaults");
  }
  for (const field of ["stale", "unfinished"]) {
    assert.equal(resetAfterSuccess(saved, saved, { ...state, [field]: issues }), "defaults");
  }
});
