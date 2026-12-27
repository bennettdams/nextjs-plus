import type { z } from "zod";
import type { ParamField, Value } from "../params/fields.js";

export type Shape = Record<string, ParamField<Value, Value | null>>;
export type Values<S extends Shape> = {
  [K in keyof S]: z.output<S[K]["schema"]> | S[K]["fallback"];
};
export type Defaults<S extends Shape> = { readonly [K in keyof S]: S[K]["fallback"] };
export type Writes<S extends Shape> = { [K in keyof S]?: Values<S>[K] | null };
