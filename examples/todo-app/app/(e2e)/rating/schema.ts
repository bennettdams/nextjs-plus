import { z } from "zod";

export const ratingSchema = z.object({
  rating: z.number("Choose a rating."),
  source: z.url("Enter a URL.").nullable().default(null),
});
