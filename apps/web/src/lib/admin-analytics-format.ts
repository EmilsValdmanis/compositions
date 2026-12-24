import { getLocale, type Locale } from "#/paraglide/runtime.js";
import { parseCalendarDate } from "./admin-analytics-date";

// Report keys are calendar dates. Keep the date fixed across browser time zones.
function dateFormatters(locale: Locale) {
  return {
    short: new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", timeZone: "UTC" }),
    full: new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }),
  };
}

const dates = { en: dateFormatters("en"), lv: dateFormatters("lv") };

export function formatFullDate(value: string) {
  return dates[getLocale()].full.format(parseCalendarDate(value));
}

export function chartDateLabels(value: string) {
  const date = parseCalendarDate(value);
  const { short, full } = dates[getLocale()];
  return { short: short.format(date), full: full.format(date) };
}
