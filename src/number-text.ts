import { z } from "zod";
import { decimalCodec } from "./form-data/numbers.js";

/** Parse a decimal draft and format saved numbers using the same locale. */
export function numberText(options: { locale?: string; error?: string } = {}) {
  const error = options.error ?? "Enter a number.";
  return z.codec(z.string(error), z.number(error), decimalCodec(options.locale));
}
