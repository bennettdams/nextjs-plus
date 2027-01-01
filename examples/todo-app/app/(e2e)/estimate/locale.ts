import "server-only";
import { cookies } from "next/headers";
import { locales } from "./schema";

export async function getUserLocale() {
  const value = (await cookies()).get("locale")?.value;
  return locales.find((locale) => locale === value) ?? "en-US";
}
