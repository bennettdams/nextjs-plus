import { z } from "zod";
import { urlString, type Defaults, type Shape, type Values, type Writes } from "./fields.js";
import { parseFields, type Source } from "./parse.js";
import { serializeFields } from "./serialize.js";

export { sp } from "./fields.js";
// Consumers emitting declarations for shared filters and routes need a public
// name for this type, which the bundler places in a private shared chunk.
export type { Source as SearchParamsSource } from "./parse.js";

type ParseOptions = { onInvalid?: "fallback" | "throw" };

export type InferSearchParams<D extends { parse(input: Source): unknown }> = Awaited<
  ReturnType<D["parse"]>
>;

export function defineSearchParams<S extends Shape>(shape: S & { [K in keyof S & symbol]: never }) {
  const fields: S = { ...shape };
  if (Object.getOwnPropertySymbols(fields).length) {
    throw new TypeError("Search parameter names cannot be symbols");
  }
  const entries = Object.entries(fields);
  for (const [key, field] of entries) {
    urlString.parse(key);
    if (!field?.schema || !field.kind) {
      throw new TypeError(`Define search parameter "${key}" with an sp helper`);
    }
  }
  const keys = Object.freeze(Object.fromEntries(entries.map(([key]) => [key, key]))) as {
    readonly [K in keyof S]: `${K & (string | number)}`;
  };

  function parse(input: Source, options?: ParseOptions): Values<S>;
  function parse(input: Promise<Source>, options?: ParseOptions): Promise<Values<S>>;
  function parse(
    input: Source | Promise<Source>,
    options?: ParseOptions,
  ): Values<S> | Promise<Values<S>>;
  function parse(input: Source | Promise<Source>, options: ParseOptions = {}) {
    function resolved(source: Source) {
      const { values, issues } = parseFields(fields, source);
      if (options.onInvalid === "throw" && issues.length) throw new z.ZodError(issues);
      return values;
    }
    if ("then" in input && typeof input.then === "function") {
      return Promise.resolve(input).then(resolved);
    }
    return resolved(input as Source);
  }

  return {
    keys,
    get defaults() {
      // Dates remain mutable even when frozen. Give each caller a fresh snapshot.
      return Object.freeze(
        Object.fromEntries(entries.map(([key, field]) => [key, field.fallback])),
      ) as Defaults<S>;
    },
    parse,
    serialize(values: Writes<S>) {
      return serializeFields(fields, values);
    },
  };
}
