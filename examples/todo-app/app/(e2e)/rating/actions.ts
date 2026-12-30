"use server";

import { ok } from "nextjs-plus";
import { defineFormAction } from "nextjs-plus/server";
import { ratingSchema } from "./schema";

export const saveRating = defineFormAction(ratingSchema, ({ data, fail }) =>
  data.rating === 1 ? fail.fields({ rating: ["Already rated."] }) : ok(data),
);
