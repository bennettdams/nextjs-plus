import assert from "node:assert/strict";
import { test, vi } from "vitest";
import * as shared from "nextjs-plus";
import * as client from "nextjs-plus/client";
import * as server from "nextjs-plus/server";

vi.mock("server-only", () => ({}));

test("the client and server re-export the same shared helpers", () => {
  for (const [name, helper] of Object.entries(shared)) {
    assert.equal(client[name], helper, name);
    assert.equal(server[name], helper, name);
  }
  assert.deepEqual(Object.keys(shared).sort(), [
    "defineSearchParams",
    "formFields",
    "param",
    "parseFormData",
    "route",
  ]);
});

test("the client and server entries export exactly the documented helpers", () => {
  const names = Object.keys(shared);
  assert.deepEqual(
    Object.keys(client).sort(),
    [...names, "useActionForm", "useSearchParamsState", "withCallbacks"].sort(),
  );
  assert.deepEqual(
    Object.keys(server).sort(),
    [
      ...names,
      "cacheTags",
      "defineCacheTags",
      "fail",
      "defineFormAction",
      "gated",
      "ok",
      "revalidateTags",
      "tag",
      "updateTags",
    ].sort(),
  );
});
