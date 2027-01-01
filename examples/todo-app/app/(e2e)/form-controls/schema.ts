import { z } from "zod";
import { hoursSchema } from "../estimate/schema";

const fields = {
  intent: z.enum(["save", "preview"]),
  attachment: z.file().nullable(),
};
export const browserSchema = z
  .discriminatedUnion("locale", [
    hoursSchema("de-DE").extend(fields),
    hoursSchema("en-US").extend(fields),
  ])
  .transform(({ hours, ...rest }) => ({ ...rest, minutes: hours * 60 }))
  .pipe(z.object({ ...fields, locale: z.enum(["en-US", "de-DE"]), minutes: z.number() }));
