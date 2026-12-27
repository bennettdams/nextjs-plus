import assert from "node:assert/strict";
import { test } from "vitest";
import { defineSearchParams, param } from "nextjs-plus";
import { z } from "zod";

const params = defineSearchParams({
  q: param.string(z.string().min(2)),
  status: param.string(z.enum(["open", "done"])),
  page: param.number(z.number().int().positive()),
  labels: param.list(z.enum(["home", "work"])),
  overdue: param.boolean(),
  due: param.date(),
});

test("exposes frozen keys and defaults, with a fresh result for each parse", async () => {
  assert.deepEqual(params.keys, {
    q: "q",
    status: "status",
    page: "page",
    labels: "labels",
    overdue: "overdue",
    due: "due",
  });
  assert.ok(Object.isFrozen(params.keys));
  assert.ok(Object.isFrozen(params.defaults));
  const result = await params.parse({ q: "", status: undefined, labels: [], page: 2 });
  assert.deepEqual(result, {
    q: null,
    status: null,
    page: null,
    labels: null,
    overdue: null,
    due: null,
  });
  assert.deepEqual(result, params.defaults);
  assert.notEqual(result, params.defaults);
});

test("reads page props and URLSearchParams consistently without changing the source", async () => {
  const page = { q: ["first", "second"], page: "3", labels: ["home", "work"], utm: "ref" };
  const raw = "q=first&q=second&page=3&labels=home&labels=work&utm=ref";
  const url = new URLSearchParams(raw);
  for (const source of [page, Promise.resolve(page), url]) {
    assert.deepEqual(await params.parse(source), {
      ...params.defaults,
      q: "first",
      page: 3,
      labels: ["home", "work"],
    });
  }
  assert.equal(url.toString(), raw);
});

test("handles parameter names that overlap with object properties", async () => {
  const special = defineSearchParams({
    ["__proto__"]: param.string(),
    constructor: param.string(),
  });
  const query = new URLSearchParams("__proto__=blue&constructor=red");
  assert.deepEqual(await special.parse(query), { ["__proto__"]: "blue", constructor: "red" });
  assert.deepEqual(await special.parse({}), special.defaults);
  assert.equal(defineSearchParams({ 3: param.string() }).keys[3], "3");
  assert.throws(() => defineSearchParams({ [Symbol("q")]: param.string() }), /symbols/);
});

test("drops only malformed fields, including a list with one invalid item", async () => {
  const bad = { q: "x", page: "0", status: "done", labels: ["work", "nope"], overdue: "false" };
  assert.deepEqual(await params.parse(bad), { ...params.defaults, status: "done", overdue: false });
  assert.throws(
    () => params.parse(bad, { onInvalid: "throw" }),
    (error) => {
      assert.ok(error instanceof z.ZodError);
      assert.deepEqual(
        error.issues.map((issue) => issue.path),
        [["q"], ["page"], ["labels", 1]],
      );
      return true;
    },
  );
});

test("distinguishes missing values from malformed ones in strict mode", async () => {
  assert.deepEqual(
    await params.parse({ q: ["", "value"], labels: "" }, { onInvalid: "throw" }),
    params.defaults,
  );
  for (const overdue of ["0", "1", "TRUE", "no", " "]) {
    assert.equal((await params.parse({ overdue })).overdue, null);
  }
  assert.equal((await params.parse({ overdue: "true" })).overdue, true);
});

test("coercing schemas validate decoded values and keep strict URL and write rules", () => {
  const page = z.coerce.number().int().positive();
  const filters = defineSearchParams({
    page: param.number(page).default(1),
    done: param.boolean(z.coerce.boolean()),
  });
  assert.deepEqual(filters.parse({ page: "2", done: "false" }), { page: 2, done: false });
  assert.equal(filters.serialize({ page: 2 }).toString(), "page=2");
  assert.equal(filters.parse({ page: "1e2" }).page, 1);
  assert.throws(() => filters.parse({ page: "0" }, { onInvalid: "throw" }), z.ZodError);
  assert.throws(() => param.number(page).default("1"), z.ZodError);
  assert.throws(() => filters.serialize({ page: "2" }), z.ZodError);
});

test("accepts finite decimals and writes them without exponents", async () => {
  const numbers = defineSearchParams({ n: param.number() });
  for (const n of ["1e2", "0x10", "+1", " ", " 1", "1.", ".5", "Infinity", "9".repeat(400)]) {
    assert.equal((await numbers.parse({ n })).n, null, n);
  }
  for (const n of [0, -0, -2.7, 1e-8, -1.234e25, Number.MAX_VALUE, Number.MIN_VALUE]) {
    const query = numbers.serialize({ n });
    assert.doesNotMatch(query.get("n"), /e/i);
    assert.equal((await numbers.parse(query)).n, n);
  }
});

test("parses zoned timestamps with or without seconds and writes full UTC timestamps", () => {
  for (const due of [
    "2026-03-01",
    "2026-03-01T10:00",
    "2026-03-01T10:00:00",
    "2026-02-30T00:00Z",
    "2026-02-30T00:00:00Z",
    "2026-03-01T10:60Z",
  ]) {
    assert.equal(params.parse({ due }).due, null);
    assert.throws(() => params.parse({ due }, { onInvalid: "throw" }), z.ZodError);
  }
  for (const raw of [
    "due=2026-03-01T09:00Z",
    "due=2026-03-01T09:00:00Z",
    "due=2026-03-01T10:00%2B01:00",
    "due=2026-03-01T10:00:00%2B01:00",
    "due=2026-03-01T03:30-05:30",
  ]) {
    const filters = params.parse(new URLSearchParams(raw), { onInvalid: "throw" });
    assert.equal(params.serialize(filters).get("due"), "2026-03-01T09:00:00.000Z");
  }
  const precise = params.parse({ due: "2026-03-01T09:00:42.123Z" });
  assert.equal(precise.due.toISOString(), "2026-03-01T09:00:42.123Z");
});

test("guards the original instant against in-place date overwrites", () => {
  const search = defineSearchParams({
    due: param.date(
      z.date().overwrite((date) => {
        date.setUTCDate(date.getUTCDate() + 1);
        return date;
      }),
    ),
  });
  const due = new Date(0);
  assert.throws(() => search.serialize({ due }), /transformation/);
  assert.equal(due.getTime(), 0);
  assert.throws(() => search.parse({ due: due.toISOString() }), /transformation/);
});

test("rejects strings that URLSearchParams would silently replace", () => {
  const search = defineSearchParams({ q: param.string(), labels: param.list(z.string()) });
  assert.throws(() => defineSearchParams({ ["\ud800"]: param.string() }), z.ZodError);
  assert.throws(() => param.string().default("\udfff"), z.ZodError);
  assert.throws(() => search.serialize({ q: "x\ud800" }), z.ZodError);
  assert.throws(() => search.serialize({ labels: ["\udfff"] }), z.ZodError);
});

test("preserves commas, literal escapes and Unicode across a URL round trip", async () => {
  const list = defineSearchParams({ labels: param.list(z.string()) });
  const labels = ["a,b", "%2C", "%25", "x+y", "café", "100%", "🍎"];
  const query = list.serialize({ labels });
  assert.deepEqual(query.getAll("labels"), labels);
  assert.ok(query.toString().startsWith("labels=a%2Cb&labels=%252C"));
  assert.deepEqual(list.parse({ labels: "home,work" }), { labels: ["home,work"] });
  assert.deepEqual(await list.parse(new URLSearchParams(query.toString())), { labels });
});

test("writes in definition order, omitting empty fields and rejecting invalid values", () => {
  const query = params.serialize({ overdue: false, labels: [], page: 2, q: "", status: null });
  assert.equal(query.toString(), "page=2&overdue=false");
  for (const page of [undefined, NaN, -Infinity, Infinity]) {
    assert.throws(() => params.serialize({ page }), z.ZodError);
  }
});

test("uses a validated fallback for absent, empty and invalid pages, including promised inputs", async () => {
  const page = param.number(z.number().int().positive());
  assert.throws(() => page.default(0), z.ZodError);
  const search = defineSearchParams({ page: page.default(1) });
  const strict = { onInvalid: "throw" };
  for (const raw of [{}, { page: "" }, { page: ["", "2"] }, { page: "1" }]) {
    assert.deepEqual(search.parse(raw, strict), { page: 1 });
  }
  for (const bad of ["0", "abc", "-2"]) {
    assert.deepEqual(search.parse({ page: bad }, { onInvalid: "fallback" }), { page: 1 });
    assert.throws(() => search.parse({ page: bad }, strict), z.ZodError);
    await assert.rejects(search.parse(Promise.resolve({ page: bad }), strict), z.ZodError);
  }
  assert.equal(search.parse({ page: ["3", "5"] }).page, 3);
  assert.equal(search.serialize({ page: 1 }).toString(), "");
  assert.equal(search.serialize({ page: null }).toString(), "");
  assert.throws(() => search.serialize({ page: 0 }), z.ZodError);
});

test("copies mutable defaults and compares dates by instant and lists in order", () => {
  const when = new Date("2026-03-01T10:00:00+01:00");
  const items = ["x", "y"];
  const search = defineSearchParams({
    when: param.date().default(when),
    items: param.list(z.string()).default(items),
    count: param.number().default(0),
    enabled: param.boolean().default(false),
  });
  const original = { when: new Date(when), items: [...items], count: 0, enabled: false };
  when.setTime(0);
  items.pop();
  search.defaults.when.setTime(0);
  search.parse({}).items.push("z");
  assert.deepEqual(search.defaults, original);
  assert.deepEqual(search.parse({ items: ["x", ""] }), original);
  assert.equal(search.serialize(original).toString(), "");
  assert.equal(search.serialize({ items: ["y", "x"] }).toString(), "items=y&items=x");
  const plain = defineSearchParams({ count: param.number(), enabled: param.boolean() });
  assert.equal(plain.serialize({ enabled: false, count: 0 }).toString(), "count=0&enabled=false");
});

test("reads repeated keys in order and reports the positions of empty list items", () => {
  const input = new URLSearchParams("labels=work&labels=home&labels=work");
  assert.deepEqual(params.parse(input).labels, ["work", "home", "work"]);
  assert.deepEqual(params.serialize(params.parse(input)), input);
  for (const labels of [
    ["", "home"],
    ["home", ""],
    ["", ""],
  ]) {
    assert.equal(params.parse({ labels }).labels, null);
    assert.throws(
      () => params.parse({ labels }, { onInvalid: "throw" }),
      (error) => {
        assert.deepEqual(error.issues[0].path, ["labels", labels.indexOf("")]);
        return true;
      },
    );
  }
});

test("reports invalid writes with field paths and never substitutes defaults", () => {
  assert.throws(
    () => params.serialize({ q: "x", status: "other", page: 0, labels: [""], due: new Date(NaN) }),
    (error) => {
      assert.ok(error instanceof z.ZodError);
      assert.deepEqual(
        error.issues.map((issue) => issue.path),
        [["q"], ["status"], ["page"], ["labels", 0], ["due"]],
      );
      return true;
    },
  );
  assert.throws(() => params.serialize({ labels: ["nope"] }), z.ZodError);
  assert.throws(() => params.serialize({ page: "3" }), z.ZodError);
});

test("preserves search input spaces unless the app opts into trimming", () => {
  const search = defineSearchParams({
    q: param.string(),
    trimmed: param.string(z.string().trim()),
  });
  const text = "what is a ";
  const query = search.serialize({ q: text, trimmed: text });
  assert.equal(query.toString(), "q=what+is+a+&trimmed=what+is+a");
  for (const source of [{ q: text, trimmed: text }, new URLSearchParams(query.toString())]) {
    assert.deepEqual(search.parse(source), { q: text, trimmed: "what is a" });
  }
});

test("normalizes once per write and preserves canonical values across round trips", () => {
  let checks = 0;
  const normalized = defineSearchParams({
    q: param.string(
      z
        .string()
        .trim()
        .refine(() => {
          checks++;
          return true;
        }),
    ),
    tags: param.list(z.string().trim()),
  });
  const query = normalized.serialize({ q: " hello ", tags: [" a ", "a,b"] });
  assert.equal(checks, 1);
  assert.equal(query.toString(), "q=hello&tags=a&tags=a%2Cb");
  const values = normalized.parse(query);
  assert.deepEqual(values, { q: "hello", tags: ["a", "a,b"] });
  assert.equal(normalized.serialize(values).toString(), query.toString());
  assert.throws(() => normalized.serialize({ tags: [" "] }), z.ZodError);
});

test("validates the normalized text in the README example for fields, items and defaults", () => {
  const term = z.string().trim().toLowerCase().min(2);
  const search = defineSearchParams({
    q: param.string(term).default("all"),
    tags: param.list(term),
  });
  const query = search.serialize({ q: " Milk ", tags: [" Home "] });
  assert.equal(query.toString(), "q=milk&tags=home");
  assert.deepEqual(search.parse(query), { q: "milk", tags: ["home"] });
  assert.equal(search.serialize(search.parse(query)).toString(), query.toString());
  assert.equal(search.serialize({ q: " ALL " }).toString(), "");
  assert.throws(() => search.serialize({ q: " a " }), z.ZodError);
  assert.throws(() => search.serialize({ tags: [" a "] }), z.ZodError);
  assert.throws(() => param.string(term).default(" a "), z.ZodError);
  assert.throws(() => param.list(term).default([" a "]), z.ZodError);
});

test("accepts a reused enum and identifies unsupported unions when defining fields", () => {
  const action = z.object({ status: z.enum(["open", "done"]) });
  const search = defineSearchParams({ status: param.string(action.shape.status) });
  assert.equal(search.parse({ status: "done" }).status, "done");
  const union = z.union([z.literal("open"), z.literal("done")]);
  assert.throws(() => param.string(union), { name: "TypeError", message: /"union"/ });
  assert.throws(() => param.list(union), { name: "TypeError", message: /"union"/ });
});

test("rejects one-way transforms and asynchronous validation", () => {
  const suffix = z.string().transform((value) => value + "!");
  assert.throws(() => param.string(suffix), /transform/);
  assert.throws(() => param.list(suffix), /transform/);
  const search = defineSearchParams({ q: param.string(z.string().refine(async () => true)) });
  assert.throws(() => search.parse({ q: "hi" }), /synchronous/);
  assert.throws(() => search.serialize({ q: "hi" }), /synchronous/);
});

test("retains the reason for each fallback internally", async () => {
  const { parseFields } = await import("../../src/search-params/parse.ts");
  const field = param.number(z.number().positive()).default(1);
  const result = parseFields({ a: field, b: field, c: field, d: field }, { b: "", c: "0", d: "1" });
  assert.deepEqual(result.values, { a: 1, b: 1, c: 1, d: 1 });
  assert.deepEqual(Object.fromEntries(result.states), {
    a: "absent",
    b: "empty",
    c: "invalid",
    d: "valid",
  });
  assert.deepEqual(
    result.issues.map((issue) => issue.path),
    [["c"]],
  );
});

test("rejects one-way overwrites, invalid timestamps and values that cannot round-trip", () => {
  const search = defineSearchParams({
    q: param.string(z.string().overwrite((v) => v + "!")),
    tags: param.list(z.string().overwrite((v) => v + "!")),
    day: param.date(),
  });
  assert.throws(() => search.serialize({ q: "bad" }), /transformation/);
  assert.throws(() => search.parse({ tags: ["bad"] }), /transformation/);
  assert.throws(() => search.serialize({ day: new Date("+010000-01-01T00:00:00Z") }), z.ZodError);
});

test.each([
  ["Unicode normalization", z.string().normalize(), "cafe\u0301", "caf\u00e9"],
  [
    "slugs",
    z.string().overwrite((v) => v.toLowerCase().replaceAll(" ", "-")),
    "Buy milk",
    "buy-milk",
  ],
  ["collapsed spaces", z.string().overwrite((v) => v.replace(/ +/g, " ")), "Buy  milk", "Buy milk"],
])("accepts text changes that settle after one run: %s", (_, schema, input, output) => {
  const search = defineSearchParams({ q: param.string(schema), tags: param.list(schema) });
  const expected = { q: output, tags: [output, "ok"] };
  assert.deepEqual(search.parse({ q: input, tags: [input, "ok"] }), expected);
  const query = search.serialize({ q: input, tags: [input, "ok"] });
  assert.deepEqual(search.parse(query), expected);
  assert.equal(search.serialize(search.parse(query)).toString(), query.toString());
  assert.equal(param.string(schema).default(input).fallback, output);
});

test("rejects text that changes again on the next run and any rewritten number", () => {
  const swap = z.string().overwrite((v) => (v === "a" ? "bb" : v === "bb" ? "BB" : v));
  const search = defineSearchParams({
    q: param.string(swap),
    n: param.number(z.number().overwrite(Math.round)),
  });
  assert.throws(() => search.parse({ q: "a" }), /transformation/);
  assert.throws(() => search.parse({ n: "1.5" }), /transformation/);
});

test("supports empty lists as defaults without sharing them", () => {
  const search = defineSearchParams({ tags: param.list(z.string()).default([]) });
  assert.deepEqual(search.parse({ tags: "" }), { tags: [] });
  assert.equal(search.serialize({ tags: [] }).toString(), "");
  assert.notEqual(search.defaults.tags, search.defaults.tags);
});

test("uses param fields consistently and lets a cleared search box default to empty text", () => {
  assert.throws(() => defineSearchParams({ q: z.string() }), /param helper/);
  const search = defineSearchParams({ q: param.string().default("") });
  assert.equal(search.parse({}).q, "");
  assert.equal(search.serialize({ q: "" }).toString(), "");
  assert.throws(() => param.string(z.string()).default(""), z.ZodError);
  const status = param.string(z.enum(["", "open"]));
  assert.throws(() => status.default(""), z.ZodError);
  const filters = defineSearchParams({ status: status.default("open") });
  assert.equal(filters.parse({ status: "" }, { onInvalid: "throw" }).status, "open");
  assert.equal(filters.serialize({ status: "" }).toString(), "");
});

test("JavaScript clear values take precedence over field validation", () => {
  const search = defineSearchParams({
    page: param.number().default(1),
    labels: param.list(z.string()).default(["home"]),
  });
  const query = search.serialize({ page: [], labels: "" });
  assert.equal(query.toString(), "");
  assert.deepEqual(search.parse(query), search.defaults);
  assert.throws(() => search.serialize({ labels: [""] }), z.ZodError);
});
