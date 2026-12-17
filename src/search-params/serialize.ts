import { z } from "zod";
import { validate, type Shape, type Value, type Writes } from "./fields.js";

function formatNumber(value: number) {
  if (Object.is(value, -0)) return "-0";
  // String(number) can emit exponents, which the decimal parser rejects.
  const [mantissa = "", exponent] = Math.abs(value).toString().split("e");
  if (!exponent) return String(value);
  const digits = mantissa.replace(".", "");
  const point = 1 + Number(exponent);
  const sign = value < 0 ? "-" : "";
  if (point <= 0) return sign + "0." + "0".repeat(-point) + digits;
  return sign + digits.padEnd(point, "0");
}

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
