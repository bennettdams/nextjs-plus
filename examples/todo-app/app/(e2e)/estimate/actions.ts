"use server";

import { ok } from "nextjs-plus";
import { defineFormAction } from "nextjs-plus/server";
import { getUserLocale } from "./locale";
import { estimateSchema } from "./schema";

export async function refreshLocale() {
  return getUserLocale();
}
export const saveEstimate = defineFormAction(
  estimateSchema,
  { guard: getUserLocale },
  ({ data, guard, fail }) =>
    data.locale === guard
      ? ok(data)
      : fail.root("Your number format changed. Check your numbers before saving again."),
);
