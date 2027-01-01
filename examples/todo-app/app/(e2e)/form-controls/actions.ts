"use server";

import { ok } from "nextjs-plus";
import { defineFormAction } from "nextjs-plus/server";
import { getUserLocale } from "../estimate/locale";
import { browserSchema } from "./schema";

export const checkBrowser = defineFormAction(
  browserSchema,
  { guard: getUserLocale },
  async ({ data, guard, fail }) => {
    if (data.locale !== guard)
      return fail.root("Your number format changed. Reload to check your hours.");
    return ok({ intent: data.intent, minutes: data.minutes, text: await data.attachment?.text() });
  },
);
