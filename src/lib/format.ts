// The one date, time and money convention for the website (docs/ui-structure/
// orders-and-booking.md §1.2). Every value is shown in Philippine time,
// whatever the browser's zone. ISO strings never reach the page.

const ZONE = "Asia/Manila";

type DateInput = string | number | Date;

function toDate(value: DateInput) {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isFinite(date.getTime()) ? date : undefined;
}

/** A calendar day such as "2026-10-02" or the date part of an ISO timestamp. */
function calendarDay(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return undefined;
  const [, year, month, day] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day), 12));
  // Date.UTC rolls an impossible day over ("2026-02-30" would be Mar 2).
  if (date.getUTCMonth() !== Number(month) - 1 || date.getUTCDate() !== Number(day))
    return undefined;
  return date;
}

function manilaParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
  return parts; // YYYY-MM-DD
}

/** Today's date in the Philippines as YYYY-MM-DD. */
export function manilaToday(now: DateInput = Date.now()) {
  return manilaParts(toDate(now) ?? new Date());
}

/** Adds whole days to a YYYY-MM-DD calendar day. */
export function addDays(day: string, days: number) {
  const date = calendarDay(day);
  if (!date) return day;
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function sameYear(day: Date, now: DateInput) {
  const current = manilaToday(now).slice(0, 4);
  return String(day.getUTCFullYear()) === current;
}

/** "Oct 2", or "Oct 2, 2027" when not the current year. For calendar days. */
export function shortDate(value: string, now: DateInput = Date.now()) {
  const day = calendarDay(value.length > 10 ? manilaDayOf(value) : value);
  if (!day) return "Date unavailable";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    ...(sameYear(day, now) ? {} : { year: "numeric" }),
  }).format(day);
}

/** "Thu, Oct 2", or "Thu, Oct 2, 2027" when not the current year. */
export function longDate(value: string, now: DateInput = Date.now()) {
  const day = calendarDay(value.length > 10 ? manilaDayOf(value) : value);
  if (!day) return "Date unavailable";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
    ...(sameYear(day, now) ? {} : { year: "numeric" }),
  }).format(day);
}

/** The Philippine calendar day of a timestamp, as YYYY-MM-DD. */
function manilaDayOf(value: string) {
  const date = toDate(value);
  return date ? manilaParts(date) : value.slice(0, 10);
}

/** "10:25 AM" in Philippine time. */
export function clockTime(value: DateInput) {
  const date = toDate(value);
  if (!date) return "Time unavailable";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: ZONE,
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

/** "Oct 2, 10:25 AM" in Philippine time (with the year when not the current one). */
export function timestamp(value: DateInput, now: DateInput = Date.now()) {
  const date = toDate(value);
  if (!date) return "Time unavailable";
  return `${shortDate(manilaParts(date), now)}, ${clockTime(date)}`;
}

/** "Today, 10:12 AM", "Yesterday, 11:05 AM", otherwise "Oct 1, 4:10 PM". */
export function relativeTimestamp(value: DateInput, now: DateInput = Date.now()) {
  const date = toDate(value);
  if (!date) return "Time unavailable";
  const day = manilaParts(date);
  const today = manilaToday(now);
  if (day === today) return `Today, ${clockTime(date)}`;
  if (day === addDays(today, -1)) return `Yesterday, ${clockTime(date)}`;
  return timestamp(date, now);
}

/** "just now", "2 min ago", then the timestamp after an hour. For live data age. */
export function dataAge(value: DateInput, now: DateInput = Date.now()) {
  const date = toDate(value);
  const current = toDate(now);
  if (!date || !current) return "Time unavailable";
  const minutes = Math.floor((current.getTime() - date.getTime()) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  return timestamp(date, now);
}

/** Whole calendar days from today (Philippine time) to a day; negative when past. */
export function daysFromToday(value: string, now: DateInput = Date.now()) {
  const day = calendarDay(value.length > 10 ? manilaDayOf(value) : value);
  const today = calendarDay(manilaToday(now));
  if (!day || !today) return undefined;
  return Math.round((day.getTime() - today.getTime()) / 86_400_000);
}

const peso = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** "₱1,250.00". */
export function money(value: number) {
  return peso.format(value);
}

/** "0917 555 0198" for an 09XXXXXXXXX mobile number; anything else as given. */
export function mobileNumber(value: string) {
  const digits = value.replace(/[\s-]/g, "");
  const match = /^(09\d{2})(\d{3})(\d{4})$/.exec(digits);
  return match ? `${match[1]} ${match[2]} ${match[3]}` : value;
}
