import { numberText } from "nextjs-plus";
import { z } from "zod";

export const locales = ["en-US", "de-DE"] as const;
export type Locale = (typeof locales)[number];

export function hoursSchema<L extends Locale>(locale: L) {
  return z.object({
    locale: z.literal(locale),
    hours: numberText({ locale, error: "Enter hours." }),
  });
}

export const estimateSchema = z.discriminatedUnion("locale", [
  hoursSchema("de-DE"),
  hoursSchema("en-US"),
]);
