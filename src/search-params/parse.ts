import { z } from "zod";
import { validate, type Shape, type Values } from "./fields.js";

export type Source = URLSearchParams | Record<string, string | readonly string[] | undefined>;
type State = "absent" | "empty" | "invalid" | "valid";

const decimal = /^-?\d+(\.\d+)?$/;
// Some Zod 4 versions require seconds by default. Accept HH:mm explicitly.
const timestamp = z.union([
  z.iso.datetime({ offset: true }),
  z.iso.datetime({ offset: true, precision: -1 }),
]);

function decode(kind: Shape[string]["kind"], raw: string[]) {
  const first = raw[0]!;
  switch (kind) {
    case "list":
      return raw;
    case "string":
      return first;
    case "number":
      return decimal.test(first) ? Number(first) : NaN;
    case "boolean":
      return first === "true" ? true : first === "false" ? false : undefined;
    case "date":
      return timestamp.safeParse(first).success ? new Date(first) : undefined;
  }
}

function read(source: Source, key: string): string[] {
  if (source instanceof URLSearchParams) return source.getAll(key);
  const raw = Object.hasOwn(source, key) ? source[key] : undefined;
  if (typeof raw === "string") return [raw];
  return Array.isArray(raw) ? raw.filter((v): v is string => typeof v === "string") : [];
}

// A redirect needs to remove malformed keys without touching blank or
// explicitly defaulted keys. All three can have the same public value.
export function parseFields<S extends Shape>(fields: S, source: Source) {
  const issues: z.core.$ZodIssue[] = [];
  const states = new Map<string, State>();
  const entries = Object.entries(fields).map(([key, field]) => {
    const raw = read(source, key);
    if (!raw.length) {
      states.set(key, "absent");
    } else if (raw[0] === "" && (field.kind !== "list" || raw.length === 1)) {
      states.set(key, "empty");
    } else {
      const result = validate(field.schema, decode(field.kind, raw));
      if (result.success) {
        states.set(key, "valid");
        return [key, result.data];
      }
      states.set(key, "invalid");
      for (const issue of result.error.issues) {
        issues.push({ ...issue, path: [key, ...issue.path] });
      }
    }
    return [key, field.fallback];
  });
  return { values: Object.fromEntries(entries) as Values<S>, states, issues };
}
