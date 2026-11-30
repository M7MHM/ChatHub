const DAY = 86_400_000;

const startOfDay = (date: Date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

export function daysBetween(date: Date, now: Date): number {
  return Math.round((startOfDay(now) - startOfDay(date)) / DAY);
}

export function formatTime(date: Date, locale: string): string {
  return new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit", numberingSystem: "latn" }).format(date);
}

export function formatDate(date: Date, locale: string): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: "short", numberingSystem: "latn" }).format(date);
}

function relativeDay(offset: number, locale: string): string {
  const label = new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(offset, "day");
  return label.charAt(0).toLocaleUpperCase(locale) + label.slice(1);
}

function weekday(date: Date, locale: string): string {
  return new Intl.DateTimeFormat(locale, { weekday: "long" }).format(date);
}

export function formatListTime(iso: string, now: Date, locale: string): string {
  const date = new Date(iso);
  const days = daysBetween(date, now);
  if (days <= 0) return formatTime(date, locale);
  if (days === 1) return relativeDay(-1, locale);
  if (days < 7) return weekday(date, locale);
  return formatDate(date, locale);
}

export function formatFileSize(bytes: number, locale: string): string {
  const [value, unit] =
    bytes >= 1024 * 1024 ? [bytes / 1024 / 1024, "megabyte"] : bytes >= 1024 ? [bytes / 1024, "kilobyte"] : [bytes, "byte"];
  return new Intl.NumberFormat(locale, {
    style: "unit",
    unit,
    unitDisplay: unit === "byte" || locale.startsWith("ar") ? "long" : "short",
    maximumFractionDigits: value < 10 ? 1 : 0,
    numberingSystem: "latn",
  }).format(value);
}

export function formatDayLabel(date: Date, now: Date, locale: string): string {
  const days = daysBetween(date, now);
  if (days <= 0) return relativeDay(0, locale);
  if (days === 1) return relativeDay(-1, locale);
  if (days < 7) return weekday(date, locale);
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", numberingSystem: "latn" }).format(date);
}
