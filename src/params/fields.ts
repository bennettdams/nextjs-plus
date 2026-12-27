import { z } from "zod";

export type Value = string | number | boolean | Date | readonly string[];
type Kind = "string" | "number" | "boolean" | "date" | "list";

// The input to the validator is already decoded. Keep the same validator for
// defaults and writes so they cannot bypass refinements like positive integers.
// Consumers emitting declarations for shared fields need a public name for this type.
export type ParamField<T extends Value, D extends T | null = null, Input extends Value = T> = {
  readonly kind: Kind;
  readonly schema: z.ZodType<T>;
  readonly fallback: D;
  default(value: Input): ParamField<T, T, Input>;
};

function copy<T extends Value | null>(value: T): T {
  return value !== null && typeof value === "object" ? structuredClone(value) : value;
}

function field<T extends Value, D extends T | null, Input extends Value = T>(
  kind: Kind,
  schema: z.ZodType<T>,
  fallback: D,
): ParamField<T, D, Input> {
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

// A value passes through its schema on every read and every write. A schema that appends
// "!" would turn "milk" into "milk!", then "milk!!", so the link to a page would change
// each time. validate() throws for such schemas.
//
// isStable() only recognizes trimming and case changes. On its own it also blocks harmless
// schemas such as z.string().normalize(). Those pass every test with text that is already
// normalized, then throw when a visitor opens a URL with "é" stored as "e" plus an accent.
// The visitor sees an error page instead of the result, a 404, or the fallback.
//
// We can't list every harmless change, so run the schema on its own output. If nothing
// changes, later reads and writes keep the value too. This runs custom checks a second
// time, so validate() only calls it when isStable() doesn't recognize the change.
//
// Numbers and dates stay strict. Rounding also settles after one run, but it would let
// /todos/1.5 open todo 2.
function keepsText<T extends Value>(schema: z.ZodType<T>, output: T): boolean {
  if (typeof output !== "string" && !Array.isArray(output)) return false;
  const { data } = schema.safeParse(output);
  if (!Array.isArray(output) || !Array.isArray(data)) return data === output;
  return data.length === output.length && data.every((item, index) => item === output[index]);
}

export function validate<T extends Value>(schema: z.ZodType<T>, value: unknown) {
  try {
    // Zod passes dates through by reference. Keep the original instant for
    // the stability check and protect the caller from in-place mutations.
    const result = schema.safeParse(value instanceof Date ? new Date(value.getTime()) : value);
    // Zod's overwrite() can also rewrite a scalar without creating a pipe.
    // Compare known changes directly to avoid invoking user refinements twice.
    if (result.success && !isStable(value, result.data) && !keepsText(schema, result.data)) {
      throw new TypeError("Unsupported parameter transformation. Use stable string normalization.");
    }
    return result;
  } catch (error) {
    if (error instanceof z.core.$ZodAsyncError) {
      throw new TypeError("Parameter validators must be synchronous", { cause: error });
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
      `Unsupported Zod schema "${schema.def.type}" for a param field. Use a scalar schema without pipes or transforms.`,
    );
  }
}

function scalar<T extends Value>(kind: Kind, base: z.ZodType<T, T>) {
  function create(): ParamField<T>;
  // Coercing schemas accept unknown input. The URL decoder still requires a typed default.
  function create<S extends ScalarSchema<T, unknown>>(
    schema: unknown extends z.input<S> ? S : never,
  ): ParamField<z.output<S>, null, T>;
  function create<S extends ScalarSchema<T>>(schema: S): ParamField<z.output<S>, null, z.input<S>>;
  function create(schema?: z.ZodType<T, T>): ParamField<T> {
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
export const param = {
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
  ): ParamField<readonly z.output<S>[], null, readonly z.input<S>[]> {
    checkSchema(item);
    const schema = z.array(text.pipe(item.refine((value) => value.length > 0, "Empty list item")));
    return field("list", schema, null);
  },
};
