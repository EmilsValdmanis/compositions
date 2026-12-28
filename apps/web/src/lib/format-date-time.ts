import { getLocale, type Locale } from "#/paraglide/runtime.js";

const options: Intl.DateTimeFormatOptions = {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Riga",
};
const dateTimeFormatters: Record<Locale, Intl.DateTimeFormat> = {
  en: new Intl.DateTimeFormat("en", options),
  lv: new Intl.DateTimeFormat("lv", options),
};

export function formatDateTime(value: string) {
  return dateTimeFormatters[getLocale()].format(new Date(value));
}
