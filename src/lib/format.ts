import { format, parseISO, isValid } from "date-fns";

/**
 * Formats a numeric amount in Indian Rupee (INR) notation by default (e.g. ₹12,500.00).
 */
export function formatCurrency(
  amount: number | string | null | undefined,
  currency = "INR"
): string {
  const numeric = typeof amount === "string" ? parseFloat(amount) : (amount ?? 0);
  const safe = Number.isFinite(numeric) ? numeric : 0;

  if (currency === "INR") {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(safe);
  }

  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

/**
 * Formats compact INR values for dashboard charts (e.g. ₹12.5k).
 */
export function formatCompactCurrency(
  amount: number,
  currency = "INR"
): string {
  const symbol = currency === "INR" ? "₹" : "$";
  if (Math.abs(amount) >= 100000) {
    return `${symbol}${(amount / 100000).toFixed(1)}L`;
  }
  if (Math.abs(amount) >= 1000) {
    return `${symbol}${(amount / 1000).toFixed(1)}k`;
  }
  return `${symbol}${amount.toFixed(0)}`;
}

/**
 * Formats an ISO date string (YYYY-MM-DD or timestamp) into a readable label.
 */
export function formatDate(
  dateStr: string | null | undefined,
  pattern = "dd MMM yyyy"
): string {
  if (!dateStr) return "—";
  const parsed = parseISO(dateStr);
  if (!isValid(parsed)) return dateStr;
  return format(parsed, pattern);
}

/**
 * Formats HH:MM:SS time strings into 12-hour readable time (e.g. 07:00 AM).
 */
export function formatTime(timeStr: string | null | undefined): string {
  if (!timeStr) return "—";
  const [hoursStr, minutesStr] = timeStr.split(":");
  const hours = Number(hoursStr);
  const minutes = Number(minutesStr);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return timeStr;
  const period = hours >= 12 ? "PM" : "AM";
  const displayHour = hours % 12 === 0 ? 12 : hours % 12;
  return `${String(displayHour).padStart(2, "0")}:${String(minutes).padStart(
    2,
    "0"
  )} ${period}`;
}

export function capitalizeLabel(value: string): string {
  return value
    .replace(/_/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

/**
 * Escapes and builds a downloadable CSV string with UTF-8 BOM for Excel compatibility.
 */
export function buildCsvContent(
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>
): string {
  const escapeCell = (cell: string | number | null | undefined): string => {
    const str = cell === null || cell === undefined ? "" : String(cell);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [
    headers.map(escapeCell).join(","),
    ...rows.map((row) => row.map(escapeCell).join(",")),
  ];

  // UTF-8 BOM ensures Excel opens ₹ (Indian Rupee) without encoding garble
  return "\uFEFF" + lines.join("\r\n");
}
