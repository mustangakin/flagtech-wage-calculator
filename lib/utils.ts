import { format, startOfWeek, addWeeks, parseISO } from "date-fns";

/**
 * Get the Tuesday that starts the week containing `date` (or today if not passed),
 * as a YYYY-MM-DD string. Weeks run Tuesday–Monday.
 */
export function getWeekStart(date: Date = new Date()): string {
  const tuesday = startOfWeek(date, { weekStartsOn: 2 }); // 2 = Tuesday
  return format(tuesday, "yyyy-MM-dd");
}

/**
 * Shift a YYYY-MM-DD week-start by N weeks (positive = forward).
 */
export function shiftWeek(weekStarting: string, weeks: number): string {
  const d = parseISO(weekStarting);
  return format(addWeeks(d, weeks), "yyyy-MM-dd");
}

/**
 * Pretty label for a week: "Mon, Jan 13 – Sun, Jan 19, 2026"
 */
export function weekLabel(weekStarting: string): string {
  const start = parseISO(weekStarting);
  const end = addWeeks(start, 1);
  end.setDate(end.getDate() - 1);
  return `${format(start, "MMM d")} – ${format(end, "MMM d, yyyy")}`;
}

/**
 * Format a number as USD with 2 decimal places. Returns "$0.00" for null/undefined.
 */
export function fmtUsd(n: number | null | undefined): string {
  if (n == null || isNaN(n)) return "$0.00";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n);
}

/**
 * Format a number as NGN with no decimal places (naira typically shown whole).
 */
export function fmtNgn(n: number | null | undefined): string {
  if (n == null || isNaN(n)) return "₦0";
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(n);
}

/**
 * Format hours like "12.5h" — trims trailing zeros.
 */
export function fmtHours(n: number | null | undefined): string {
  if (n == null || isNaN(n)) return "0h";
  return `${parseFloat(n.toFixed(2))}h`;
}


export function fmtDate(dateStr: string): string {
  return format(parseISO(dateStr), 'EEE, MMM d');
}
/**
 * Merge tailwind class strings — tiny inline version (no clsx dependency).
 */
export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}
