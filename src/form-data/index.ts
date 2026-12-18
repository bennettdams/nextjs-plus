import { z } from "zod";
import { decodeDecimal, decodeTimestamp } from "../decode.js";
import { describeField, type Field } from "./fields.js";
import { localizedDecimal } from "./numbers.js";

type FormKey<S extends z.ZodObject> = Exclude<keyof S["shape"], symbol | `$ACTION_${string}`>;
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
type FieldValue<T> = T extends {
  _zod: { def: { innerType: infer U } | { element: infer U } | { in: infer U } };
}
  ? FieldValue<U>
  : z.output<T>;
type NumberKey<S extends z.ZodObject> = {
  [K in FormKey<S>]: FieldValue<S["shape"][K]> extends number ? `${K}` : never;
}[FormKey<S>];

type Options<S extends z.ZodObject> = {
  locale?: string;
  nativeNumbers?: readonly NumberKey<S>[];
  extra?: Partial<z.input<S>>;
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
  if (field.kind === "string") return value;
  if (field.kind === "file") return invalid("Expected a file");
  if (value === "") return field.nullable ? null : undefined;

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

export function parseFormData<S extends z.ZodObject>(
  schema: S,
  form: FormData,
  options: Options<NoInfer<S>> = {},
): z.ZodSafeParseResult<z.output<S>> {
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
  function invalid(path: (string | number)[], message: string) {
    // Zod 4.0 requires the input property. Never include a submitted value.
    issues.push({ code: "custom", path, message, input: undefined });
  }

  const input: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
  const extra = options.extra ?? {};
  for (const [key, value] of Object.entries(extra)) {
    if (!Object.hasOwn(shape, key) || key.startsWith("$ACTION_")) {
      throw new TypeError(`Unknown extra field "${key}"`);
    }
    if (form.has(key)) invalid([key], "Field supplied twice");
    input[key] = value;
  }

  for (const key of keys) {
    if (Object.hasOwn(input, key)) continue;
    const nativeNumber = nativeNumbers.get(key);
    const field = nativeNumber ?? describeField(shape[key]!, key);
    const entries = form.getAll(key);
    if (!field.multiple && entries.length > 1) {
      invalid([key], "Expected a single value");
      continue;
    }
    // Browsers submit an unnamed empty file when no file was selected.
    const values = entries.filter(
      (value) =>
        field.kind !== "file" || typeof value === "string" || value.name !== "" || value.size !== 0,
    );
    if (!values.length) continue;
    const parseNumber = nativeNumber ? decodeDecimal : defaultNumber;
    const decoded = values.map((value, index) =>
      decode(field, value, parseNumber, (message) => {
        invalid(field.multiple ? [key, index] : [key], message);
      }),
    );
    if (field.multiple) input[key] = decoded;
    else if (decoded[0] !== undefined) input[key] = decoded[0];
  }

  if (issues.length)
    return { success: false, error: new z.ZodError(issues) as z.ZodError<z.output<S>> };
  return schema.safeParse(input);
}
