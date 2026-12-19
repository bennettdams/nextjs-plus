import { formFields } from "nextjs-plus/form-data";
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

export const todoFields = formFields(todoSchema);
export const todoOptions = { nativeNumbers: [todoFields.hours] };

export const changeSchema = z.object({
  todoId: z.uuid("Invalid todo ID."),
  intent: z.enum(["complete", "delete"], "Choose Complete or Delete."),
});

export const changeFields = formFields(changeSchema);
