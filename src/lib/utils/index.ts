import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(amount: number, currency: string = "SAR", locale: string = "ar-SA") {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
  }).format(amount);
}

export function formatDate(date: string | Date, locale: string = "ar-SA") {
  return new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(new Date(date));
}

export function formatDateTime(date: string | Date, locale: string = "ar-SA") {
  return new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(date));
}

export function formatTime(date: string | Date, locale: string = "ar-SA") {
  return new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(date));
}

// For an event's start–end range. Same-day events show "Nov 20, 5:00 PM
// – 9:00 PM"; a multi-day span (the end time rolled past midnight) shows
// the full end date too. `endsAt` is optional since most of the app
// still treats it as such (see migration 029).
export function formatDateRange(startsAt: string | Date, endsAt: string | null | undefined, locale: string = "ar-SA") {
  const start = formatDateTime(startsAt, locale);
  if (!endsAt) return start;
  const startDay = new Date(startsAt).toDateString();
  const endDay = new Date(endsAt).toDateString();
  return startDay === endDay ? `${start} – ${formatTime(endsAt, locale)}` : `${start} – ${formatDateTime(endsAt, locale)}`;
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^\w-]+/g, "")
    .replace(/--+/g, "-")
    .trim();
}
