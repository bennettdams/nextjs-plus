import { formFields } from "nextjs-plus";
import { z } from "zod";
import { labels } from "./filters";

export const todoSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, {
      error: ({ input }) => (input === "" ? "Enter a title." : "Use at least three characters."),
    })
    .max(100),
  label: z.enum(labels, "Choose a list."),
  hours: z
    .number("Enter a number of hours.")
    .positive("Hours must be positive.")
    .nullable()
    .optional(),
});

export const editSchema = todoSchema.extend({ id: z.uuid("Invalid todo ID.") });

export const todoFields = formFields(todoSchema);
export const todoOptions = { nativeNumbers: [todoFields.hours] };

export const changeSchema = z.object({
  todoId: editSchema.shape.id,
  intent: z.enum(["complete", "delete"], "Choose Complete or Delete."),
});

export const changeFields = formFields(changeSchema);
