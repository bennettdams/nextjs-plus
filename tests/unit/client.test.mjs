import assert from "node:assert/strict";
import { test } from "vitest";
import { defineSearchParams, param } from "nextjs-plus";
import { z } from "zod";
import { applyPatch, preparePatch, resetQuery } from "../../src/search-params/client/patch.ts";

const filters = defineSearchParams({
  status: param.string(),
  page: param.number(z.number().positive()).default(1),
  labels: param.list(z.string()),
  due: param.date(),
  ["__proto__"]: param.string(),
});

function patch(current, values, drop = false) {
  return applyPatch(filters, current, preparePatch(filters, values, drop));
}

test("a patch updates only the supplied keys and keeps repeated and unknown values", () => {
  const current = new URLSearchParams("utm=1&page=0&labels=a&labels=b&utm=2&__proto__=x");
  const next = patch(current, { status: "done" });
  assert.equal(next.toString(), "status=done&page=0&labels=a&labels=b&__proto__=x&utm=1&utm=2");
  assert.equal(
    patch(next, { page: null, labels: ["b", "a"], ["__proto__"]: null }, true).toString(),
    "status=done&labels=b&labels=a",
  );
  assert.equal(patch(next, resetQuery).toString(), "utm=1&utm=2");
  assert.equal(patch(next, resetQuery, true).size, 0);
  assert.equal(current.toString(), "utm=1&page=0&labels=a&labels=b&utm=2&__proto__=x");
});

test("equivalent writes keep the original query object, key order and date spelling", () => {
  const current = new URLSearchParams("x=1&due=2026-03-01T11:00%2B01:00&labels=a&labels=a");
  const due = new Date("2026-03-01T10:00:00Z");
  assert.equal(patch(current, {}), current);
  assert.equal(patch(current, { labels: ["a", "a"], due, page: 1 }), current);
  assert.notEqual(patch(current, { due: new Date(0) }), current);
  assert.notEqual(patch(current, { labels: ["a"] }), current);
  assert.notEqual(patch(current, {}, true), current);
});

test("an invalid patch leaves the current query intact", () => {
  const current = new URLSearchParams("page=2&status=done");
  for (const invalid of [undefined, null, false, 0, "", []]) {
    assert.throws(() => patch(current, invalid), TypeError);
  }
  assert.throws(() => patch(current, { page: 0, status: null }), z.ZodError);
  assert.throws(() => patch(current, { page: undefined }), z.ZodError);
  assert.equal(current.toString(), "page=2&status=done");
});

test("a delayed patch snapshots mutable values and preserves fields from the final URL", () => {
  const labels = ["home"];
  const due = new Date("2026-03-01T10:00:00Z");
  const edit = preparePatch(filters, { labels, due, page: null }, false);
  labels.push("work");
  due.setTime(0);
  const final = new URLSearchParams("status=open&page=2&due=2026-03-01T11:00%2B01:00&utm=x");
  const result = applyPatch(filters, final, edit);
  assert.equal(result.toString(), "status=open&labels=home&due=2026-03-01T11%3A00%2B01%3A00&utm=x");
});
