import { z } from "zod";

export const workspaceSchema = z.object({
  name: z.string().trim().min(3, "Use at least three characters.").max(60),
});
