const JAKARTA_DATE_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function jakartaDay(now = new Date()): string {
  // en-CA yields YYYY-MM-DD in Asia/Jakarta time.
  return JAKARTA_DATE_FORMATTER.format(now);
}

export function jakartaMonthStart(day: string): string {
  return `${day.slice(0, 8)}01`;
}

export function jakartaMonth(day: string): string {
  return day.slice(0, 7);
}
