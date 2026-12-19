import { defineSearchParams, sp, type InferSearchParams } from "nextjs-plus/search-params";
import { z } from "zod";

export const labels = ["home", "work"] as const;
const page = z.coerce.number().int().positive();
const label = z.enum(labels);
export const pageSchema = z.object({ page: page.nullable() });
export const labelsSchema = z.object({ labels: z.array(label).default([]) });

export const filters = defineSearchParams({
  status: sp.string(z.enum(["open", "done"])),
  page: sp.number(page).default(1),
  labels: sp.list(label),
  q: sp.string(),
});

export type Filters = InferSearchParams<typeof filters>;
