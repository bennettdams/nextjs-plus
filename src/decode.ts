import { z } from "zod";

const decimal = /^-?\d+(\.\d+)?$/;
// Some Zod 4 versions require seconds by default. Accept HH:mm explicitly.
const timestamp = z.union([
  z.iso.datetime({ offset: true }),
  z.iso.datetime({ offset: true, precision: -1 }),
]);

export function decodeDecimal(text: string) {
  return decimal.test(text) ? Number(text) : NaN;
}

export function decodeTimestamp(text: string) {
  return timestamp.safeParse(text).success ? new Date(text) : undefined;
}
