import { z } from "zod";

export const batchSchema = z
  .object({
    todos: z
      .array(
        z.object({
          id: z.string(),
          title: z.string().trim().min(1, "Enter a title."),
          priority: z.number().int().min(0).max(10),
        }),
      )
      .min(1, "Add a todo."),
  })
  .superRefine(({ todos }, ctx) => {
    const titles = new Set<string>();
    for (const [index, todo] of todos.entries()) {
      const title = todo.title.toLowerCase();
      if (title && titles.has(title)) {
        ctx.addIssue({
          code: "custom",
          path: ["todos", index, "title"],
          message: "Duplicate title.",
        });
      }
      titles.add(title);
    }
  });
