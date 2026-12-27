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

export function formatNumber(value: number) {
  if (Object.is(value, -0)) return "-0";
  // String(number) can emit exponents, which the decimal parser rejects.
  const [mantissa = "", exponent] = Math.abs(value).toString().split("e");
  if (!exponent) return String(value);
  const digits = mantissa.replace(".", "");
  const point = 1 + Number(exponent);
  const sign = value < 0 ? "-" : "";
  if (point <= 0) return sign + "0." + "0".repeat(-point) + digits;
  return sign + digits.padEnd(point, "0");
}

export function decodeTimestamp(text: string) {
  return timestamp.safeParse(text).success ? new Date(text) : undefined;
}
