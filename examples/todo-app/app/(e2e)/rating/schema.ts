import { z } from "zod";

// An unanswered slider starts at null. A successful submission always has a number.
const requiredRating = z
  .number()
  .nullable()
  .transform((value, ctx) => {
    if (value !== null) return value;
    ctx.addIssue({ code: "custom", message: "Choose a rating." });
    return z.NEVER;
  });

export const ratingSchema = z.object({
  rating: requiredRating,
  source: z
    .string()
    .transform((text) => text || null)
    .pipe(z.url("Enter a URL.").nullable()),
});
