import assert from "node:assert/strict";
import { test } from "vitest";
import { formErrors } from "../../src/actions/client/errors.ts";

test("group repeated and nested issues by field and keep unmapped messages visible", () => {
  const issues = [
    { path: ["items", 2, "name"], message: "Invalid name" },
    { path: [], message: "Could not save" },
    { path: ["items", 0], message: "Required" },
    { path: ["ownerId"], message: "Unknown owner" },
    { path: ["toString"], message: "Unknown control" },
    { path: [Symbol()], message: "Unknown symbol" },
  ];
  const errors = formErrors({ items: "items" }, issues, new Set());
  assert.deepEqual(errors.fields.get("items"), ["Invalid name", "Required"]);
  assert.deepEqual(errors.root, [
    "Could not save",
    "Unknown owner",
    "Unknown control",
    "Unknown symbol",
  ]);
});

test("editing one field hides only its returned messages", () => {
  const errors = formErrors(
    { title: "title", label: "label" },
    [
      { path: ["title"], message: "Already used" },
      { path: ["label"], message: "Choose a list" },
      { path: [], message: "Try again" },
    ],
    new Set(["title"]),
  );
  assert.deepEqual([...errors.fields], [["label", ["Choose a list"]]]);
  assert.deepEqual(errors.root, ["Try again"]);
});
