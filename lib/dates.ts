// Calendar-date helpers on "YYYY-MM-DD" strings. All math in UTC so there is never a timezone shift.

export const isYmd = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));

const toDate = (ymd: string) => new Date(`${ymd}T00:00:00Z`);
const fromDate = (d: Date) => d.toISOString().slice(0, 10);

export function addDays(ymd: string, n: number): string {
  const d = toDate(ymd);
  d.setUTCDate(d.getUTCDate() + n);
  return fromDate(d);
}

export function addMonths(ymd: string, n: number): string {
  const d = toDate(ymd);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + n);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return fromDate(d);
}

/** 0 = Monday … 6 = Sunday (weeks start on Monday). */
export const weekdayMon = (ymd: string) => (toDate(ymd).getUTCDay() + 6) % 7;

export const startOfWeek = (ymd: string) => addDays(ymd, -weekdayMon(ymd));
export const startOfMonth = (ymd: string) => `${ymd.slice(0, 7)}-01`;

export function daysBetween(from: string, to: string): number {
  return Math.round((toDate(to).getTime() - toDate(from).getTime()) / 86400000);
}

export function range(from: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => addDays(from, i));
}

/** 6-week month grid (Mon-start) covering the month of `ymd`. */
export function monthGrid(ymd: string): string[] {
  return range(startOfWeek(startOfMonth(ymd)), 42);
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export const monthName = (ymd: string) => MONTHS[Number(ymd.slice(5, 7)) - 1];
export const dayNum = (ymd: string) => Number(ymd.slice(8, 10));
export const dowShort = (ymd: string) => DOW[weekdayMon(ymd)];

/** "November 2026", "Nov 16 – 22, 2026", "Nov 30 – Dec 6, 2026", "Monday, 16 November 2026". */
export function rangeLabel(view: "day" | "week" | "month", anchor: string): string {
  const y = anchor.slice(0, 4);
  if (view === "month") return `${monthName(anchor)} ${y}`;
  if (view === "day") return `${["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][weekdayMon(anchor)]}, ${dayNum(anchor)} ${monthName(anchor)} ${y}`;
  const s = startOfWeek(anchor);
  const e = addDays(s, 6);
  const sm = monthName(s).slice(0, 3);
  const em = monthName(e).slice(0, 3);
  return sm === em ? `${sm} ${dayNum(s)} – ${dayNum(e)}, ${e.slice(0, 4)}` : `${sm} ${dayNum(s)} – ${em} ${dayNum(e)}, ${e.slice(0, 4)}`;
}

/** "HH:MM" (24h) → "2:30 PM". */
export function formatTime(hhmm: string | null): string {
  if (!hhmm) return "";
  const [h, m] = hhmm.split(":").map(Number);
  const ap = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 || 12;
  return m ? `${h12}:${String(m).padStart(2, "0")} ${ap}` : `${h12} ${ap}`;
}

export const minutesOf = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};
