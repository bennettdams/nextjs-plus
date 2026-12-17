import { defineSearchParams, sp, type InferSearchParams } from "nextjs-plus/search-params";
import { z } from "zod";

export const labels = ["home", "work"] as const;
export const filters = defineSearchParams({
  status: sp.string(z.enum(["open", "done"])),
  page: sp.number(z.number().int().positive()).default(1),
  labels: sp.list(z.enum(labels)),
  q: sp.string(),
});

export type Filters = InferSearchParams<typeof filters>;
