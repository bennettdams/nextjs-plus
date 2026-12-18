import { z } from "zod";

export type Value = string | number | boolean | Date | readonly string[];
type Kind = "string" | "number" | "boolean" | "date" | "list";

// The input to the validator is already decoded. Keep the same validator for
// defaults and writes so they cannot bypass refinements like positive integers.
type Field<T extends Value, D extends T | null = null, Input extends Value = T> = {
  readonly kind: Kind;
  readonly schema: z.ZodType<T>;
  readonly fallback: D;
  default(value: Input): Field<T, T, Input>;
};

export type Shape = Record<string, Field<Value, Value | null>>;
export type Values<S extends Shape> = {
  [K in keyof S]: z.output<S[K]["schema"]> | S[K]["fallback"];
};
export type Defaults<S extends Shape> = { readonly [K in keyof S]: S[K]["fallback"] };
export type Writes<S extends Shape> = { [K in keyof S]?: Values<S>[K] | null };

function copy<T extends Value | null>(value: T): T {
  return value !== null && typeof value === "object" ? structuredClone(value) : value;
}

function field<T extends Value, D extends T | null, Input extends Value = T>(
  kind: Kind,
  schema: z.ZodType<T>,
  fallback: D,
): Field<T, D, Input> {
  return Object.freeze({
    kind,
    schema,
    // A frozen Date can still be mutated. Never expose the stored reference.
    get fallback() {
      return copy(fallback);
    },
    default(value: Input) {
      // Zod's default shortcut would skip validation. Snapshot mutable inputs.
      const result = validate(schema, copy(value));
      if (!result.success) throw result.error;
      return field<T, T, Input>(kind, schema, result.data);
    },
  });
}

function isStable(input: unknown, output: Value): boolean {
  if (Object.is(input, output)) return true;
  if (typeof input === "string" && typeof output === "string") {
    const trimmed = input.trim();
    return [input, trimmed].some(
      (text) => output === text || output === text.toLowerCase() || output === text.toUpperCase(),
    );
  }
  if (input instanceof Date && output instanceof Date) return input.getTime() === output.getTime();
  return (
    Array.isArray(input) &&
    Array.isArray(output) &&
    output.length === input.length &&
    output.every((item: string, index) => isStable(input[index], item))
  );
}

export function validate<T extends Value>(schema: z.ZodType<T>, value: unknown) {
  try {
    // Zod passes dates through by reference. Keep the original instant for
    // the stability check and protect the caller from in-place mutations.
    const result = schema.safeParse(value instanceof Date ? new Date(value.getTime()) : value);
    // Zod's overwrite() can also rewrite a scalar without creating a pipe.
    // Check the output directly to avoid invoking user refinements twice.
    if (result.success && !isStable(value, result.data)) {
      throw new TypeError(
        "Unsupported search parameter transformation. Use stable string normalization.",
      );
    }
    return result;
  } catch (error) {
    if (error instanceof z.core.$ZodAsyncError) {
      throw new TypeError("Search parameter validators must be synchronous", { cause: error });
    }
    throw error;
  }
}

// A Zod transform can change a value on every pass through the URL. Accept
// direct validators (including built-in normalization) instead of arbitrary pipes.
const schemaKinds = ["string", "enum", "literal", "number", "boolean", "date"] as const;
type ScalarSchema<T, Input = T> = z.ZodType<T, Input> & {
  def: { type: (typeof schemaKinds)[number] };
};

function checkSchema(schema: z.ZodType) {
  if (!schemaKinds.some((kind) => kind === schema.def.type)) {
    throw new TypeError(
      `Unsupported Zod schema "${schema.def.type}" for search params. Use a scalar schema without pipes or transforms.`,
    );
  }
}

function scalar<T extends Value>(kind: Kind, base: z.ZodType<T, T>) {
  function create(): Field<T>;
  // Coercing schemas accept unknown input. The URL decoder still requires a typed default.
  function create<S extends ScalarSchema<T, unknown>>(
    schema: unknown extends z.input<S> ? S : never,
  ): Field<z.output<S>, null, T>;
  function create<S extends ScalarSchema<T>>(schema: S): Field<z.output<S>, null, z.input<S>>;
  function create(schema?: z.ZodType<T, T>): Field<T> {
    if (!schema) return field(kind, base, null);
    checkSchema(schema);
    const checked = base.pipe(schema).pipe(base);
    // An empty string represents absence in a URL. Never encode a populated
    // field as empty just because its normalized value is blank.
    return field(
      kind,
      kind === "string" ? checked.refine((v) => v !== "", "Empty text") : checked,
      null,
    );
  }
  return create;
}

// URLSearchParams replaces unpaired UTF-16 surrogates with U+FFFD.
export const urlString = z.string().regex(/^[^\uD800-\uDFFF]*$/u, "Invalid Unicode");
// Stop before the item validator, including on early Zod 4 releases.
const text = urlString.min(1, { abort: true });
export const sp = {
  string: scalar("string", urlString),
  number: scalar("number", z.number()),
  boolean: scalar("boolean", z.boolean()),
  // Only four-digit UTC years can be read back by the ISO parser.
  date: scalar(
    "date",
    z
      .date()
      .refine(
        (value) => value.getUTCFullYear() >= 0 && value.getUTCFullYear() <= 9999,
        "Expected a four-digit UTC year",
      ),
  ),
  list<S extends ScalarSchema<string>>(
    item: S,
  ): Field<readonly z.output<S>[], null, readonly z.input<S>[]> {
    checkSchema(item);
    const schema = z.array(text.pipe(item.refine((value) => value.length > 0, "Empty list item")));
    return field("list", schema, null);
  },
};
