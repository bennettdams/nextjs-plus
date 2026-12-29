import "server-only";
import { cookies } from "next/headers";

const locales = ["en-US", "de-DE"];

// The browser can change the cookie, so ignore unknown values.
export async function getUserLocale() {
  const locale = (await cookies()).get("locale")?.value ?? "";
  return locales.includes(locale) ? locale : "en-US";
}
