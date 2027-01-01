import { decodeDecimal, formatNumber } from "../decode.js";

export function decimalCodec(locale?: string) {
  if (locale === undefined) return { decode: decodeDecimal, encode: formatNumber };
  if (!Intl.NumberFormat.supportedLocalesOf(locale).length) {
    throw new RangeError(`Unsupported number locale: ${locale}`);
  }
  const format = new Intl.NumberFormat(locale, { numberingSystem: "latn" });
  const parts = format.formatToParts(-1234567.8);
  const decimal = parts.find((part) => part.type === "decimal")!.value;
  const group = parts.find((part) => part.type === "group")?.value;
  // Some locales use U+2212 or include a direction mark before the sign.
  const negativePrefix = parts
    .slice(
      0,
      parts.findIndex((part) => part.type === "integer"),
    )
    .map((part) => part.value)
    .join("");

  function decode(text: string) {
    const prefix = text.startsWith("-") ? "-" : negativePrefix;
    const negative = prefix !== "" && text.startsWith(prefix);
    const unsigned = negative ? text.slice(prefix.length) : text;
    const [integer, fraction, extra] = unsigned.split(decimal, 3);
    if (!integer || extra !== undefined || (fraction !== undefined && !/^\d+$/.test(fraction)))
      return NaN;

    let digits = integer;
    if (group && integer.includes(group)) {
      digits = integer.replaceAll(group, "");
      // Compare with the locale's actual grouping, including e.g. 12,34,567.
      // A finite JS number has at most 309 integer digits.
      if (!/^\d{1,309}$/.test(digits) || format.format(BigInt(digits)) !== integer) return NaN;
    } else if (!/^\d+$/.test(digits)) return NaN;

    return decodeDecimal(
      (negative ? "-" : "") + digits + (fraction === undefined ? "" : "." + fraction),
    );
  }

  // Grouping is optional. Preserve all digits, including small values that
  // Intl.NumberFormat would round to zero with its default precision.
  return { decode, encode: (value: number) => formatNumber(value).replace(".", decimal) };
}
