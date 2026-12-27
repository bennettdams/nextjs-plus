import assert from "node:assert/strict";
import { test, vi } from "vitest";
import { NextRequest } from "next/server.js";
import { defineSearchParams, route, param } from "nextjs-plus";
import { z } from "zod";

vi.mock("next/navigation", () => ({
  notFound() {
    throw new Error("not found");
  },
  redirect(destination) {
    throw Object.assign(new Error("redirect"), { destination });
  },
}));

const search = defineSearchParams({
  status: param.string(z.enum(["open", "done"])),
  page: param.number(z.number().int().positive()).default(1),
  labels: param.list(z.enum(["home", "work"])),
});
const list = route("/todos", { search });
const detail = route("/todos/[todoId]", { search });

test("builds static and dynamic links using the search writer", () => {
  assert.equal(route("/").href(), "/");
  assert.equal(route("/todos").parseSearchParams, undefined);
  assert.equal(list.href(), "/todos");
  assert.equal(list.href({ page: 1 }), "/todos");
  assert.equal(detail.href({ todoId: 0 }), "/todos/0");
  assert.equal(
    detail.href({ todoId: "Buy + 100%/雪%20?#" }, { labels: ["home", "work"], status: "done" }),
    "/todos/Buy%20%2B%20100%25%2F%E9%9B%AA%2520%3F%23?status=done&labels=home&labels=work",
  );
  assert.throws(() => detail.href({ todoId: 1 }, { page: 0 }), z.ZodError);
});

test("encodes each catch-all segment separately and supports omitted optional paths", () => {
  const files = route("/[user]/files/[...path]", { typedRoutes: false });
  assert.equal(files.href({ user: "a b", path: ["c/d", 2] }), "/a%20b/files/c%2Fd/2");
  for (const path of [undefined, [], "abc", ["ok", ""], [".."], [true]]) {
    assert.throws(() => files.href({ user: 1, path }), TypeError);
  }
  const docs = route("/docs/[[...parts]]", { search, typedRoutes: false });
  assert.equal(docs.href(), "/docs");
  assert.equal(docs.href({}, { page: 2 }), "/docs?page=2");
  assert.equal(docs.href({ parts: ["a", "b"] }), "/docs/a/b");
  for (const path of ["/files/[...]", "/files/[[...]]"]) {
    assert.throws(() => route(path, { typedRoutes: false }), TypeError);
  }
});

test("rejects empty and traversal segments and requires an app-local path", () => {
  for (const todoId of ["", ".", "..", undefined, null, ["item"]]) {
    assert.throws(() => detail.href({ todoId }), TypeError);
  }
  for (const path of [
    "https://example.com",
    "//example.com",
    "/\\example.com",
    "/a/..",
    "/a/%2e",
    "/x?y",
    "/x#z",
  ]) {
    assert.throws(() => route(path, { typedRoutes: false }), TypeError);
  }
});

test("fallback and throw use the same search contract and issue paths", async () => {
  const searchParams = Promise.resolve({ page: "0", labels: ["home", "unknown"], status: "open" });
  assert.deepEqual(await list.parseSearchParams({ searchParams }, { onInvalid: "fallback" }), {
    status: "open",
    page: 1,
    labels: null,
  });
  await assert.rejects(
    list.parseSearchParams({ searchParams }, { onInvalid: "throw" }),
    (error) => {
      assert.ok(error instanceof z.ZodError);
      assert.deepEqual(
        error.issues.map((issue) => issue.path),
        [["page"], ["labels", 1]],
      );
      return true;
    },
  );
});

test("correction deletes every occurrence of invalid keys without rewriting valid fields", async () => {
  const input = "page=0&status=open&utm=x&labels=work&utm=y&page=2&labels=bad&empty=";
  const searchParams = new URLSearchParams(input);
  await assert.rejects(list.parseSearchParams({ searchParams }), {
    destination: "/todos?status=open&utm=x&utm=y&empty=",
  });
  assert.equal(searchParams.toString(), input);
  assert.deepEqual(
    await list.parseSearchParams({ searchParams: { status: "", page: "1", other: "x" } }),
    {
      status: null,
      page: 1,
      labels: null,
    },
  );
});

test("redirects use current encoded params and reject decoded dot segments", async () => {
  const searchParams = { labels: ["home", "bad"], page: "1", status: "", utm: ["x", "y"] };
  const params = Promise.resolve({ todoId: "Buy%20%2B%20100%25%2F%E9%9B%AA%2520" });
  await assert.rejects(detail.parseSearchParams({ searchParams, params }), {
    destination: "/todos/Buy%20%2B%20100%25%2F%E9%9B%AA%2520?page=1&status=&utm=x&utm=y",
  });
  await assert.rejects(
    detail.parseSearchParams({ searchParams, params: { todoId: "%2E." } }),
    TypeError,
  );
  await assert.rejects(list.parseSearchParams({ searchParams: { page: "-1" } }), {
    destination: "/todos",
  });
});

test("propagates failures when there is no invalid key to remove", async () => {
  const error = new z.ZodError([{ code: "custom", path: [], message: "unexpected" }]);
  const broken = defineSearchParams({
    q: param.string(
      z.string().refine(() => {
        throw error;
      }),
    ),
  });
  const page = route("/todos", { search: broken });
  await assert.rejects(
    page.parseSearchParams({ searchParams: { q: "a" } }),
    (caught) => caught === error,
  );
});

test("API requests use the declared path and raw context params without mutating the URL", async () => {
  const api = route("/api/todos/[todoId]", { search });
  const input = "https://example.org/alias?page=0&status=open&utm=x&utm=y&blank=";
  const request = new NextRequest(input);
  for (const todoId of ["100%", "a%20b", "%2E.", "a b+c/雪"]) {
    const context = { params: Promise.resolve({ todoId }) };
    await assert.rejects(api.parseSearchParams(request, context), {
      destination: api.href({ todoId }) + "?status=open&utm=x&utm=y&blank=",
    });
  }
  assert.equal(request.nextUrl.href, input);
  await assert.rejects(
    api.parseSearchParams(request, { params: Promise.resolve({ todoId: ".." }) }),
    TypeError,
  );
});

test("API requests honor the third argument for fallback and strict reads", async () => {
  const api = route("/api/todos/[todoId]", { search });
  const request = new NextRequest("https://example.org/api/todos/42?page=0&labels=bad&status=done");
  const context = { params: Promise.resolve({ todoId: "42" }) };
  assert.deepEqual(await api.parseSearchParams(request, context, { onInvalid: "fallback" }), {
    status: "done",
    page: 1,
    labels: null,
  });
  await assert.rejects(api.parseSearchParams(request, context, { onInvalid: "throw" }), (error) => {
    assert.ok(error instanceof z.ZodError);
    assert.deepEqual(
      error.issues.map((issue) => issue.path),
      [["page"], ["labels", 0]],
    );
    return true;
  });
});

test("API corrections encode raw catch-all items and allow omitted optional parts", async () => {
  const api = route("/api/files/[[...parts]]", { search });
  const request = new NextRequest("https://example.org/api/files?page=bad");
  const params = Promise.resolve({ parts: ["a/b", "100%", "a%20b"] });
  await assert.rejects(api.parseSearchParams(request, { params }, { onInvalid: "redirect" }), {
    destination: "/api/files/a%2Fb/100%25/a%2520b",
  });
  await assert.rejects(api.parseSearchParams(request, { params: Promise.resolve({}) }), {
    destination: "/api/files",
  });
});

test("pages and API endpoints read the same query and preserve the same ID on redirect", async () => {
  const filters = defineSearchParams({
    q: param.string(),
    labels: param.list(z.string()),
    page: param.number(z.number().positive()).default(1),
  });
  const page = route("/todos/[id]", { search: filters });
  const api = route("/api/todos/[id]", { search: filters });
  const id = "a%20b";
  const path = "/todos/a%2520b";
  const query = "q=a%2520b%2Bc+%E9%9B%AA&labels=a%2Fb&labels=work&labels=work";
  const props = {
    params: Promise.resolve({ id: "a%2520b" }),
    searchParams: Promise.resolve({ q: "a%20b+c 雪", labels: ["a/b", "work", "work"], page: "0" }),
  };
  const request = new NextRequest("https://example.org/api" + path + "?" + query + "&page=0");
  const context = { params: Promise.resolve({ id }) };
  const expected = { q: "a%20b+c 雪", labels: ["a/b", "work", "work"], page: 1 };
  assert.deepEqual(await page.parseSearchParams(props, { onInvalid: "fallback" }), expected);
  assert.deepEqual(
    await api.parseSearchParams(request, context, { onInvalid: "fallback" }),
    expected,
  );
  await assert.rejects(page.parseSearchParams(props), { destination: path + "?" + query });
  await assert.rejects(api.parseSearchParams(request, context), {
    destination: "/api" + path + "?" + query,
  });
});

test("only matching scalar path fields without defaults are allowed", () => {
  assert.equal(detail.parseParams, undefined);
  for (const todoId of [
    param.string().default("42"),
    param.number().default(1),
    param.list(z.string()),
    param.boolean(),
    param.date(),
    z.string(),
    undefined,
  ]) {
    assert.throws(() => route("/todos/[todoId]", { params: { todoId } }), TypeError);
  }
  for (const [path, params, message] of [
    ["/todos/[todoId]", {}, /param\.string\(\).*"todoId" in "\/todos\/\[todoId\]"/],
    ["/todos/[todoId]", { id: param.string() }, 'Unknown path parameter "id" in "/todos/[todoId]"'],
    ["/todos/[todoId]", { todoId: param.number(), extra: param.number() }, /"extra"/],
    ["/todos/[todoId]", { todoId: param.number(), [Symbol("x")]: param.number() }, /Symbol\(x\)/],
    ["/todos/[todoId]", null, /Expected an object.*"\/todos\/\[todoId\]"/],
    ["/todos", {}, /"\/todos" has no path parameters/],
  ]) {
    assert.throws(() => route(path, { params }), { name: "TypeError", message });
  }
});

test("paths share numeric decoding with search and validate outgoing values without coercion", async () => {
  const todoId = param.number(z.coerce.number().int().positive());
  const todo = route("/todos/[todoId]", { params: { todoId }, search });
  const props = { params: Promise.resolve({ todoId: "%30%34%32" }), searchParams: { page: "2" } };
  const parsed = await todo.parseParams(props);
  assert.deepEqual(parsed, { todoId: 42 });
  assert.equal(todo.href(parsed, await todo.parseSearchParams(props)), "/todos/42?page=2");
  for (const value of ["1e2", "0x10", " 1", "+1", "1.5", "0", "", "%zz", undefined, ["1"]]) {
    await assert.rejects(todo.parseParams({ params: { todoId: value } }), /not found/);
  }
  for (const value of ["42", true, null, NaN, Infinity, -1, 0, 1.5]) {
    assert.throws(() => todo.href({ todoId: value }), z.ZodError);
  }
  const numbers = route("/[n]", { params: { n: param.number() } });
  for (const n of [1e-8, Number.MAX_SAFE_INTEGER, Number.MIN_SAFE_INTEGER, -0]) {
    const text = numbers.href({ n }).slice(1);
    assert.deepEqual(await numbers.parseParams({ params: { n: text } }), { n });
  }
});

test("path numbers reject integers that could be rounded to another ID", async () => {
  const page = route("/[id]", { params: { id: param.number() } });
  const api = route("/api/[id]", { params: { id: param.number() } });
  const request = new NextRequest("https://example.org/api");
  const expected = (error) => {
    assert.ok(error instanceof z.ZodError);
    assert.deepEqual(error.issues, [
      { code: "custom", path: ["id"], message: "Integer outside the safe range" },
    ]);
    return true;
  };
  for (const id of ["9007199254740992", "9007199254740993", "-9007199254740993"]) {
    const params = Promise.resolve({ id });
    await assert.rejects(page.parseParams({ params }), /not found/);
    await assert.rejects(page.parseParams({ params }, { onInvalid: "throw" }), expected);
    await assert.rejects(api.parseParams(request, { params }, { onInvalid: "throw" }), expected);
    assert.throws(() => page.href({ id: Number(id) }), expected);
  }
});

test("path reads decode pages once and leave handler segments alone", async () => {
  const params = { name: param.string(z.string().trim()) };
  const page = route("/[name]", { params });
  const request = new NextRequest("https://example.org/api");
  const api = route("/api/[name]", { params });
  for (const name of ["100%", "a%20b", "%2E.", "a b+c/雪"]) {
    const props = {
      params: { name: encodeURIComponent(name) },
      get searchParams() {
        throw new Error("unexpected query read");
      },
    };
    assert.deepEqual(await page.parseParams(props), { name });
    assert.deepEqual(await api.parseParams(request, { params: Promise.resolve({ name }) }), {
      name,
    });
    assert.equal(page.href({ name }), "/" + encodeURIComponent(name));
  }
  for (const name of [".", "..", " .. ", " "]) {
    assert.throws(() => page.href({ name }), z.ZodError);
    await assert.rejects(
      page.parseParams({ params: { name: encodeURIComponent(name) } }),
      /not found/,
    );
  }
  await assert.rejects(
    api.parseParams(request, { params: Promise.resolve({ name: ".." }) }, { onInvalid: "throw" }),
    z.ZodError,
  );
});

test("a path schema can normalize text without failing on a visitor's URL", async () => {
  const page = route("/[name]", { params: { name: param.string(z.string().normalize()) } });
  const api = route("/api/[name]", {
    params: { name: param.string(z.string().overwrite((v) => v.replace(/\W/g, ""))) },
  });
  assert.deepEqual(await page.parseParams({ params: { name: "cafe%CC%81" } }), {
    name: "caf\u00e9",
  });
  assert.equal(page.href({ name: "cafe\u0301" }), "/caf%C3%A9");
  const request = new NextRequest("https://example.org/api");
  // Nothing remains after the schema removes the punctuation.
  await assert.rejects(
    api.parseParams(request, { params: Promise.resolve({ name: "!!!" }) }),
    /not found/,
  );
});

test("unsupported path validators do not blame search parameters", async () => {
  for (const [schema, message] of [
    [z.string().refine(async () => true), "Parameter validators must be synchronous"],
    [z.string().overwrite((v) => v + "!"), /^Unsupported parameter transformation/],
  ]) {
    const page = route("/[name]", { params: { name: param.string(schema) } });
    const expected = { name: "TypeError", message };
    assert.throws(() => page.href({ name: "a" }), expected);
    await assert.rejects(page.parseParams({ params: { name: "a" } }), expected);
  }
  assert.throws(() => param.string(z.string().transform((v) => v)), {
    name: "TypeError",
    message: /for a param field/,
  });
});

test("catch-all schemas check every segment and report indexed issues", async () => {
  const path = route("/[locale]/[...ids]", {
    params: {
      locale: param.string(z.enum(["en", "de"])),
      ids: param.number(z.number().int().positive()),
    },
  });
  const values = await path.parseParams({ params: { locale: "en", ids: ["1", "2"] } });
  assert.deepEqual(values, { locale: "en", ids: [1, 2] });
  assert.equal(path.href(values), "/en/1/2");
  function check(error) {
    assert.ok(error instanceof z.ZodError);
    assert.deepEqual(
      error.issues.map((issue) => issue.path),
      [["locale"], ["ids", 1]],
    );
    return true;
  }
  await assert.rejects(
    path.parseParams({ params: { locale: "fr", ids: ["1", "0"] } }, { onInvalid: "throw" }),
    check,
  );
  assert.throws(() => path.href({ locale: "fr", ids: [1, 0] }), check);
  const optional = route("/docs/[[...parts]]", { params: { parts: param.string() } });
  assert.deepEqual(await optional.parseParams({ params: {} }), {});
  assert.equal(optional.href(), "/docs");
  assert.throws(() => optional.href({ parts: [] }), z.ZodError);
  assert.equal(optional.href({ parts: ["a/b", "c"] }), "/docs/a%2Fb/c");
});
