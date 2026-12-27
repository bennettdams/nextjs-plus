import { z } from "zod";
import { formatNumber } from "../decode.js";
import { validate, type Value } from "../params/fields.js";
import type { Shape, Writes } from "./shape.js";

function encode(value: Value): readonly string[] {
  if (typeof value === "number") return [formatNumber(value)];
  if (value instanceof Date) return [value.toISOString()];
  return typeof value === "object" ? value : [String(value)];
}

export function serializeFields<S extends Shape>(fields: S, values: Writes<S>) {
  const query = new URLSearchParams();
  const issues: z.core.$ZodIssue[] = [];
  for (const [key, field] of Object.entries(fields)) {
    if (!Object.hasOwn(values, key)) continue;
    const value = values[key];
    if (value === null || value === "" || (Array.isArray(value) && !value.length)) continue;
    const result = validate(field.schema, value);
    if (!result.success) {
      for (const issue of result.error.issues) {
        issues.push({ ...issue, path: [key, ...issue.path] });
      }
      continue;
    }
    const items = encode(result.data);
    const fallback = field.fallback;
    if (fallback !== null) {
      const defaults = encode(fallback);
      if (items.length === defaults.length && items.every((item, i) => item === defaults[i]))
        continue;
    }
    for (const item of items) query.append(key, item);
  }
  if (issues.length) throw new z.ZodError(issues);
  return query;
}
