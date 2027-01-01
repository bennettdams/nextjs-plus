import type { z } from "zod";

type Issue = {
  readonly path: readonly (string | number)[];
  readonly message: string;
};

export type ActionFailure = {
  readonly status: "error";
  readonly issues: readonly [Issue, ...Issue[]];
};

export type ActionResult<T = unknown> = ReturnType<typeof ok<T>> | ActionFailure;

export function ok<T>(data: T) {
  return { status: "success" as const, data };
}

function issue(path: readonly PropertyKey[], message: unknown): Issue {
  if (typeof message !== "string" || !message.trim()) {
    throw new TypeError("Expected a nonempty action error message");
  }
  // An unsupported path cannot identify a control. Show its message at the root.
  const valid = path.every(
    (part): part is string | number => typeof part === "string" || Number.isSafeInteger(part),
  );
  return { path: valid ? [...path] : [], message };
}

function failure([first, ...rest]: Issue[]): ActionFailure {
  if (!first) throw new TypeError("Expected at least one action error");
  return { status: "error", issues: [first, ...rest] };
}

export function failureAt(path: readonly PropertyKey[], message: string): ActionFailure {
  return failure([issue(path, message)]);
}

function root(message: string): ActionFailure {
  return failureAt([], message);
}

function fields(
  errors: Record<string, readonly string[]>,
  rootErrors: readonly string[] = [],
): ActionFailure {
  const issues: Issue[] = [];
  function append(path: string[], messages: readonly string[]) {
    if (!Array.isArray(messages)) throw new TypeError("Expected an array of action errors");
    for (const message of messages) issues.push(issue(path, message));
  }
  for (const [name, messages] of Object.entries(errors)) append([name], messages);
  append([], rootErrors);
  return failure(issues);
}

function fromSchema(error: z.ZodError): ActionFailure {
  return failure(error.issues.map(({ path, message }) => issue(path, message)));
}

export const fail = { root, fields, fromSchema };
