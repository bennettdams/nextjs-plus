import { z } from "zod";
import { decodeDecimal, formatNumber } from "../decode.js";
import { validate, type ParamField } from "../params/fields.js";
import type { compilePath, ParamEncoding, Params } from "./path.js";

type PathField = ParamField<string | number>;
export type PathFields = Record<string, PathField>;
type Output<F extends PathFields, K> = z.output<F[K & string]["schema"]>;

// Keep optionality and catch-all cardinality from the template. The field
// describes one segment, even when the path accepts many.
export type PathValues<P extends string, F, T = Params<P>> = F extends PathFields
  ? {
      [K in keyof T]: NonNullable<T[K]> extends readonly unknown[]
        ? readonly [Output<F, K>, ...Output<F, K>[]]
        : Output<F, K>;
    }
  : T;

type ParametersList = ReturnType<typeof compilePath>["parameters"];

export function compileParams(path: string, parameters: ParametersList, fields: PathFields) {
  const keys = new Set(parameters.map(({ key }) => key));
  if (!keys.size)
    throw new TypeError(`"${path}" has no path parameters. Remove the params option.`);
  if (!fields) throw new TypeError(`Expected an object with the path parameters of "${path}"`);
  for (const key of Reflect.ownKeys(fields)) {
    if (typeof key !== "string" || !keys.has(key)) {
      throw new TypeError(`Unknown path parameter "${String(key)}" in "${path}"`);
    }
  }
  const descriptors = parameters.map((part) => {
    const field = Object.hasOwn(fields, part.key) && fields[part.key];
    if (
      !field ||
      !field.schema ||
      (field.kind !== "string" && field.kind !== "number") ||
      field.fallback !== null
    ) {
      throw new TypeError(
        `Expected param.string() or param.number() without a default for "${part.key}" in "${path}"`,
      );
    }
    return { ...part, field };
  });

  // Reads decode URL text. Writes validate the original type before formatting.
  return function parse(params: Record<string, unknown>, mode: ParamEncoding | "write") {
    const issues: z.core.$ZodIssue[] = [];
    const output = Object.create(null) as Record<string, unknown>;
    function invalid(path: (string | number)[], message = "Invalid path segment") {
      issues.push({ code: "custom", path, message });
    }
    function segment(field: PathField, value: unknown, path: (string | number)[]) {
      if (mode !== "write") {
        if (typeof value !== "string") return invalid(path);
        let text = value;
        if (mode === "encoded") {
          try {
            text = decodeURIComponent(text);
          } catch {
            return invalid(path);
          }
        }
        value = field.kind === "number" ? decodeDecimal(text) : text;
      }
      const result = validate(field.schema, value);
      if (!result.success) {
        for (const issue of result.error.issues)
          issues.push({ ...issue, path: [...path, ...issue.path] });
        return;
      }
      const item = result.data;
      // A larger integer may have been rounded to a different ID.
      if (typeof item === "number" && Number.isInteger(item) && !Number.isSafeInteger(item)) {
        return invalid(path, "Integer outside the safe range");
      }
      if (item === "." || item === ".." || item === "") return invalid(path);
      return mode === "write" && typeof item === "number" ? formatNumber(item) : item;
    }

    for (const { key, many, optional, field } of descriptors) {
      const value = Object.hasOwn(params, key) ? params[key] : undefined;
      if (optional && value === undefined) continue;
      if (!many) output[key] = segment(field, value, [key]);
      else if (!Array.isArray(value) || !value.length) invalid([key]);
      else output[key] = Array.from(value, (item, i) => segment(field, item, [key, i]));
    }
    return issues.length ? { error: new z.ZodError(issues) } : { data: { ...output } };
  };
}
