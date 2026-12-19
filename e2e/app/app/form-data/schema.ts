import { formFields } from "nextjs-plus/form-data";
import { z } from "zod";

export const todo = z.object({
  done: z.boolean().default(false),
  labels: z.array(z.string()).default([]),
  due: z.iso.date(),
  reminder: z.date(),
  hours: z.number(),
  priority: z.number(),
  attachment: z.file().optional(),
});

export const fields = formFields(todo);
