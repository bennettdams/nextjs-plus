"use server";

import { ok } from "nextjs-plus";
import { defineFormAction } from "nextjs-plus/server";
import { getUserLocale } from "./locale";
import { estimateSchema } from "./schema";

export const saveEstimate = defineFormAction(
  estimateSchema,
  { locale: getUserLocale },
  ({ data }) => ok(data),
);
