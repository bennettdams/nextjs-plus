import { defineSearchParams, param, type InferSearchParams } from "nextjs-plus";
import { z } from "zod";

export const labels = ["home", "work"] as const;
const page = z.coerce.number("Enter a page number.").int().positive();
const label = z.enum(labels);
export const pageSchema = z.object({ page: page.nullable() });
export const labelsSchema = z.object({ labels: z.array(label).default([]) });

export const filters = defineSearchParams({
  status: param.string(z.enum(["open", "done"])),
  page: param.number(page).default(1),
  labels: param.list(label),
  q: param.string(),
});

export type Filters = InferSearchParams<typeof filters>;
