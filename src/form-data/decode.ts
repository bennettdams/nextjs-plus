import { z } from "zod";
import { decodeDecimal, decodeTimestamp } from "../decode.js";
import { describeField, type Field } from "./fields.js";
import { localizedDecimal } from "./numbers.js";

type FormKey<S extends z.ZodObject> = Exclude<keyof S["shape"], symbol | `$ACTION_${string}`>;
export type FormName<S extends z.ZodObject> = `${FormKey<S>}`;
type Names<S extends z.ZodObject> = {
  readonly [K in FormKey<S>]: `${K}`;
};

function formKeys(shape: object) {
  if (Object.getOwnPropertySymbols(shape).length) {
    throw new TypeError("Form field names cannot be symbols");
  }
  return Object.keys(shape).filter((key) => {
    // Zod can drop __proto__ from its output. FormData replaces lone surrogates
    // with U+FFFD, so two distinct schema keys could read the same control.
    if (key === "__proto__" || /[\uD800-\uDFFF]/u.test(key)) {
      throw new TypeError(`Unsupported form field name ${JSON.stringify(key)}`);
    }
    return !key.startsWith("$ACTION_");
  });
}

export function formFields<S extends z.ZodObject>(schema: S): Names<S> {
  const keys = formKeys(schema.shape);
  return Object.freeze(Object.fromEntries(keys.map((key) => [key, key]))) as Names<S>;
}

// Follow the same wrappers as describeField. A pipe's output can differ from
// its input, and a coercing number schema accepts unknown input.
type Wrapper = "optional" | "nullable" | "default" | "prefault" | "readonly" | "nonoptional";
type Unwrap<T> = T extends {
  _zod: { def: { type: Wrapper; innerType: infer U } | { type: "pipe"; in: infer U } };
}
  ? Unwrap<U>
  : T;
type Scalar<T> = Unwrap<T> extends z.core.$ZodArray<infer U> ? Unwrap<U> : Unwrap<T>;

// As in describeField, all choices must use the same decoder.
type Choice = z.core.$ZodType<string> | z.core.$ZodType<number> | z.core.$ZodType<boolean>;
// A widened ZodType has no known kind. Leave it to describeField at runtime.
type Unsupported<T extends z.core.SomeType> = T["_zod"]["def"]["type"] extends "enum" | "literal"
  ? Exclude<T, Choice>
  : Extract<T["_zod"]["def"]["type"], Field["kind"]> extends never
    ? T
    : never;

export type UnsupportedKeys<S extends z.ZodObject> = {
  [K in FormKey<S>]: Unsupported<Scalar<S["shape"][K]>> extends never ? never : K;
}[FormKey<S>];

export type FormSchema<S extends z.ZodObject> = S & {
  shape: Record<UnsupportedKeys<S>, never>;
};

type Null<T> = T extends { _zod: { def: { type: "nullable" } } }
  ? null
  : T extends {
        _zod: { def: { type: Wrapper; innerType: infer U } | { type: "pipe"; in: infer U } };
      }
    ? Null<U>
    : never;

// Coercing schemas default to unknown input. Use the decoded scalar type
// before any transforms.
type Input<T> = unknown extends z.input<T> ? z.output<Unwrap<T>> : z.input<T>;
// The decoder reads an empty control as null if the input accepts it.
type HiddenValue<T> = Extract<Input<T>, string | number | boolean | Date> | Null<T>;

/** The values a hidden control can submit. Read the shape so loose objects keep their keys. */
export type HiddenValues<S extends z.ZodObject> = {
  [K in FormKey<S> as `${K}`]: HiddenValue<S["shape"][K]>;
};

type Numeric = z.core.$ZodType<number> & { _zod: { def: { type: "number" | "literal" | "enum" } } };
export type NumberKey<S extends z.ZodObject> = {
  [K in FormKey<S>]: Scalar<S["shape"][K]> extends Numeric ? `${K}` : never;
}[FormKey<S>];

export type Options<S extends z.ZodObject> = {
  locale?: string;
  nativeNumbers?: readonly NumberKey<S>[];
  extra?: [FormKey<S>] extends [never]
    ? Record<string, never>
    : Partial<Pick<z.input<S>, FormKey<S> & keyof z.input<S>>>;
};

function decode(
  field: Field,
  value: FormDataEntryValue,
  parseNumber: (value: string) => number,
  invalid: (message: string) => void,
) {
  if (typeof value !== "string") {
    if (field.kind === "file") return value;
    return invalid("Expected text");
  }
  if (field.kind === "file") return invalid("Expected a file");
  if (value === "" && field.nullable) return null;
  if (field.kind === "string") return value;
  if (value === "") {
    if (field.rejectBlank) return invalid("Expected on, true, or false");
    return undefined;
  }

  switch (field.kind) {
    case "number": {
      const result = parseNumber(value);
      return Number.isFinite(result) ? result : invalid("Expected a decimal number");
    }
    case "boolean":
      if (value === "on" || value === "true") return true;
      if (value === "false") return false;
      return invalid("Expected on, true, or false");
    case "date": {
      const date = decodeTimestamp(value);
      return date && Number.isFinite(date.getTime())
        ? date
        : invalid("Expected a timestamp with a time zone");
    }
  }
}

export function decodeFormData<S extends z.ZodObject>(
  schema: S,
  form: FormData,
  options: Options<NoInfer<S>> = {},
) {
  const defaultNumber =
    options.locale === undefined ? decodeDecimal : localizedDecimal(options.locale);
  const shape: Record<string, z.core.$ZodType> = schema.shape;
  const keys = formKeys(shape);
  const nativeNumbers = new Map<string, Field>();
  for (const key of options.nativeNumbers ?? []) {
    const field = keys.includes(key) && describeField(shape[key]!, key);
    if (!field || field.kind !== "number") {
      throw new TypeError(`Expected a numeric form field for nativeNumbers: "${key}"`);
    }
    nativeNumbers.set(key, field);
  }
  const issues: z.core.$ZodIssue[] = [];
  // Drop malformed values here so the remaining fields can still be checked.
  const decodedShape = { ...shape };
  function invalid(path: (string | number)[], message: string) {
    issues.push({ code: "custom", path, message });
  }

  const input: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
  const extra: Record<string, unknown> = options.extra ?? {};
  // Inherited getters can otherwise silently leave a trusted field open to form input.
  const prototype: unknown = Object.getPrototypeOf(extra);
  if (prototype !== Object.prototype && prototype !== null) {
    throw new TypeError("Expected a plain object for extra");
  }
  for (const key of Reflect.ownKeys(extra)) {
    if (typeof key !== "string" || !Object.hasOwn(shape, key) || key.startsWith("$ACTION_")) {
      throw new TypeError(`Unknown extra field "${String(key)}"`);
    }
    if (form.has(key)) {
      invalid([key], "Field supplied twice");
      delete decodedShape[key];
    }
    input[key] = extra[key];
  }

  for (const key of keys) {
    if (Object.hasOwn(input, key)) continue;
    const nativeNumber = nativeNumbers.get(key);
    const field = nativeNumber ?? describeField(shape[key]!, key);
    const entries = form.getAll(key);
    if (!field.multiple && entries.length > 1) {
      invalid([key], "Expected a single value");
      delete decodedShape[key];
      continue;
    }
    // Browsers submit an unnamed empty file when no file was selected.
    const values = entries.filter(
      (value) =>
        field.kind !== "file" || typeof value === "string" || value.name !== "" || value.size !== 0,
    );
    if (!values.length) continue;
    const parseNumber = nativeNumber ? decodeDecimal : defaultNumber;
    const failed = new Set<number>();
    const decoded = values.map((value, index) =>
      decode(field, value, parseNumber, (message) => {
        failed.add(index);
        const path = field.multiple ? [key, index] : [key];
        // Optional and defaulted fields can accept undefined. Resolve the
        // scalar's error against the submitted value before that happens.
        const resolved = z.core.util.finalizeIssue(
          { code: "invalid_type", expected: field.kind, inst: field.schema, input: value, path },
          { error: () => message },
          z.config(),
        );
        // Keep the public decoder issue code even when Zod supplies the text.
        invalid(path, resolved.message);
      }),
    );
    if (failed.size) {
      const { item } = field;
      // Check the other items at their original index, without the array's rules.
      if (item) {
        const items = decoded.map((_, index) => (failed.has(index) ? z.unknown() : item));
        decodedShape[key] = z.tuple(items as [z.core.$ZodType, ...z.core.$ZodType[]]);
      } else delete decodedShape[key];
    }
    if (field.multiple) input[key] = decoded;
    else if (decoded[0] !== undefined) input[key] = decoded[0];
  }

  return { input, issues, decodedShape };
}
