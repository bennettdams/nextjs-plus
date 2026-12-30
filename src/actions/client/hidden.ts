import { formatNumber } from "../../decode.js";

export function hiddenValue(
  name: string,
  value: string | number | boolean | Date | null,
  locale?: string,
) {
  // The decoder reads empty text as null for nullable fields.
  if (value === null) return "";
  if (
    (typeof value === "number" && !Number.isFinite(value)) ||
    (value instanceof Date && Number.isNaN(value.getTime()))
  ) {
    throw new TypeError(`Expected a finite number or a valid date for hidden field "${name}"`);
  }
  if (value instanceof Date) return value.toISOString();
  if (typeof value !== "number") return String(value);
  const decimal = formatNumber(value);
  if (locale === undefined) return decimal;

  // Preserve all digits even when the locale would round the displayed value.
  const parts = new Intl.NumberFormat(locale, { numberingSystem: "latn" }).formatToParts(-1.5);
  const separator = parts.find((part) => part.type === "decimal")!.value;
  return decimal.replace(".", separator);
}

const nonEditable = new Set(["hidden", "submit", "reset", "button"]);

export function isVisibleControl(
  control: Element,
): control is HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement {
  return (
    (control instanceof HTMLInputElement && !nonEditable.has(control.type)) ||
    control instanceof HTMLSelectElement ||
    control instanceof HTMLTextAreaElement
  );
}

// Return the names without a visible control. A field can have only hidden
// inputs or buttons, or no control at all. A checkbox can share a name with a
// hidden fallback, so keep its errors inline.
export function withoutVisibleControl(form: HTMLFormElement, names: Iterable<string>) {
  const remaining = new Set(names);
  const controls = Reflect.get(HTMLFormElement.prototype, "elements", form);
  for (const control of controls) {
    if (isVisibleControl(control)) remaining.delete(control.name);
  }
  return remaining;
}
