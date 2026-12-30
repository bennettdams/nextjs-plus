import assert from "node:assert/strict";
import { afterEach, test, vi } from "vitest";
import { cacheTag, revalidateTag, updateTag } from "next/cache.js";
import {
  cacheTags,
  defineCacheTags,
  guarded,
  revalidateTags,
  tag,
  updateTags,
} from "nextjs-plus/server";

vi.mock("server-only", () => ({}));
vi.mock("next/cache.js", () => ({
  cacheTag: vi.fn(),
  updateTag: vi.fn(),
  revalidateTag: vi.fn(),
}));

afterEach(() => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

const tags = defineCacheTags({
  "all_Todos-1": tag(),
  todos: tag((id) => id),
  todo: tag((workspace, id) => [workspace, id]),
});

test("static, scalar and composite tags encode each part exactly once", () => {
  assert.equal(tags["all_Todos-1"], "all_Todos-1");
  assert.equal(tags.todos(42), "todos:42");
  assert.equal(tags.todos(0), "todos:0");
  assert.equal(tags.todo("a:b", "c"), "todo:a%3Ab:c");
  assert.equal(tags.todo("a", "b:c"), "todo:a:b%3Ac");
  assert.equal(tags.todo("a%3Ab", "c"), "todo:a%253Ab:c");
  assert.equal(tags.todo("a, b", "☃/"), "todo:a%2C%20b:%E2%98%83%2F");
  assert.equal(defineCacheTags({ ["__proto__"]: tag() }).__proto__, "__proto__");
  assert.ok(Object.isFrozen(tags));
});

test("invalid names, definitions and empty or ambiguous parts fail before registration", () => {
  for (const key of ["", "one:two", "one,two", " ", "a/b", "ü", Symbol()]) {
    assert.throws(() => defineCacheTags({ [key]: tag() }), TypeError);
  }
  assert.throws(() => tag(undefined), TypeError);
  assert.throws(() => defineCacheTags({ __proto__: tag() }), TypeError);
  assert.throws(() => defineCacheTags({ todos: {} }), TypeError);
  for (const part of ["", null, undefined, true, NaN, Infinity, {}, [], ["a", ""], Array(2)]) {
    assert.throws(() => tags.todos(part), TypeError);
  }
  assert.throws(() => tags.todo("a", ""), TypeError);
  assert.throws(() => tags.todos("\ud800"), URIError);
});

test("each batch skips conditional values and preserves first occurrence order", () => {
  const values = [false, null, undefined, "", 0];
  const options = { profile: "max" };
  cacheTags(...values);
  updateTags();
  revalidateTags(options, ...values);
  const a = tags.todos("a");
  const b = tags.todo("a", 1);
  const batch = [a, ...values, b, a, b];
  cacheTags(...batch);
  updateTags(...batch);
  revalidateTags(options, ...batch);
  revalidateTags({ profile: { expire: 0 } }, a);
  assert.deepEqual(cacheTag.mock.calls, [[a, b]]);
  assert.deepEqual(updateTag.mock.calls, [[a], [b]]);
  assert.deepEqual(revalidateTag.mock.calls, [
    [a, "max"],
    [b, "max"],
    [a, { expire: 0 }],
  ]);
});

test("a missing or invalid profile never falls back to unprofiled revalidation", () => {
  for (const profile of [undefined, "", " ", null, {}, { expire: -1 }, { expire: Infinity }]) {
    assert.throws(() => revalidateTags({ profile }, tags.todos(1)), TypeError);
  }
  assert.equal(revalidateTag.mock.calls.length, 0);
});

for (const mode of ["production", "development"]) {
  test(`tag builders enforce the encoded length in ${mode}`, () => {
    vi.stubEnv("NODE_ENV", mode);
    const key = "a".repeat(256);
    assert.equal(defineCacheTags({ [key]: tag() })[key], key);
    assert.equal(tags.todos("a".repeat(247) + ":").length, 256);
    const error = {
      name: "RangeError",
      message: /^A cache tag must be at most 256 characters after encoding$/,
    };
    assert.throws(() => defineCacheTags({ [key + "b"]: tag() }), error);
    assert.throws(() => tags.todos("a".repeat(248) + ":"), error);
    assert.throws(() => tags.todo("private", "☃".repeat(28)), error);
  });

  test(`cacheTags rejects an oversized batch before registration in ${mode}`, () => {
    vi.stubEnv("NODE_ENV", mode);
    const batch = Array.from({ length: 128 }, (_, i) => tags.todos(i));
    cacheTags(...batch, false, undefined);
    assert.throws(() => cacheTags(...batch, tags.todos("private")), {
      name: "RangeError",
      message: /^cacheTags accepts at most 128 distinct tags per call$/,
    });
    assert.deepEqual(cacheTag.mock.calls, [batch]);
  });
}

test("duplicates count once and warn only in development without logging values", () => {
  vi.stubEnv("NODE_ENV", "development");
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const batch = Array.from({ length: 128 }, (_, i) => tags.todos("private" + i));
  cacheTags(...batch, batch[0]);
  vi.stubEnv("NODE_ENV", "production");
  cacheTags(...batch, batch[0]);
  assert.deepEqual(cacheTag.mock.calls, [batch, batch]);
  assert.equal(warn.mock.calls.length, 1);
  assert.match(warn.mock.calls[0][0], /Duplicate/);
  assert.doesNotMatch(JSON.stringify(warn.mock.calls), /private/);
});

test("the guard checks every requested resource and viewer before even a warm read", async () => {
  const allowed = new Set(["a/alex", "a/sam"]);
  const denied = new Error("Access denied");
  const guard = vi.fn(async (workspace, viewer) => {
    await Promise.resolve();
    if (!allowed.has(workspace + "/" + viewer)) throw denied;
  });
  const cache = new Map();
  const read = vi.fn(async (workspace, viewer, id) => {
    const key = JSON.stringify([workspace, viewer, id]);
    if (!cache.has(key)) cache.set(key, { viewer, id });
    return cache.get(key);
  });
  const query = guarded(guard, read);
  const first = await query("a", "alex", 1);
  assert.equal(await query("a", "alex", 1), first);
  await assert.rejects(query("b", "alex", 1), (error) => error === denied);
  assert.deepEqual(await query("a", "sam", 1), { viewer: "sam", id: 1 });
  allowed.delete("a/alex");
  await assert.rejects(query("a", "alex", 1), (error) => error === denied);
  assert.deepEqual(guard.mock.calls, [
    ["a", "alex", 1],
    ["a", "alex", 1],
    ["b", "alex", 1],
    ["a", "sam", 1],
    ["a", "alex", 1],
  ]);
  assert.equal(read.mock.calls.length, 3);
});

test("a no-argument guard and the query both propagate exceptions unchanged", async () => {
  const error = new Error("redirect");
  const reject = () => {
    throw error;
  };
  const query = vi.fn(reject);
  await assert.rejects(guarded(() => false, query)(1), TypeError);
  await assert.rejects(guarded(reject, query)(1), (cause) => cause === error);
  assert.equal(query.mock.calls.length, 0);
  await assert.rejects(guarded(() => {}, query)(1), (cause) => cause === error);
  assert.deepEqual(query.mock.calls, [[1]]);
});
