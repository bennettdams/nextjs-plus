import assert from "node:assert/strict";
import { test, vi } from "vitest";
import * as shared from "nextjs-plus";
import * as client from "nextjs-plus/client";
import * as server from "nextjs-plus/server";

vi.mock("server-only", () => ({}));

test("each entry exports exactly the documented helpers", () => {
  assert.deepEqual(Object.keys(shared).sort(), [
    "defineSearchParams",
    "fail",
    "formFields",
    "numberText",
    "ok",
    "param",
    "parseFormData",
    "route",
  ]);
  assert.deepEqual(Object.keys(client).sort(), [
    "useActionForm",
    "useSearchParamsState",
    "withCallbacks",
  ]);
  assert.deepEqual(Object.keys(server).sort(), [
    "cacheTags",
    "defineCacheTags",
    "defineFormAction",
    "guarded",
    "revalidateTags",
    "tag",
    "updateTags",
  ]);
});
