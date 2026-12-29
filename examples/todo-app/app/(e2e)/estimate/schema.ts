import { z } from "zod";

export const estimateSchema = z.object({ hours: z.number("Enter a number of hours.") });
