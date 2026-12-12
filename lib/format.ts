// Twin of ../newEMApple/lib/format.ts: keep money/date formatting identical in both apps.

/** ₹1,80,000 (Indian digit grouping). */
export function formatINR(value: number | string | null | undefined): string {
  const v = typeof value === "string" ? Number(value) : value;
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  const n = Math.round(v);
  const digits = Math.abs(n).toString();
  const last3 = digits.slice(-3);
  const rest = digits.slice(0, -3);
  const grouped = rest ? `${rest.replace(/\B(?=(\d{2})+(?!\d))/g, ",")},${last3}` : last3;
  return `${n < 0 ? "-" : ""}₹${grouped}`;
}

/** ₹1.8L / ₹2.4Cr for KPI cards and charts. */
export function formatINRCompact(value: number): string {
  if (value >= 1e7) return `₹${(value / 1e7).toFixed(1).replace(/\.0$/, "")}Cr`;
  if (value >= 1e5) return `₹${(value / 1e5).toFixed(1).replace(/\.0$/, "")}L`;
  if (value >= 1e3) return `₹${(value / 1e3).toFixed(1).replace(/\.0$/, "")}K`;
  return formatINR(value);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "YYYY-MM-DD" → "12 Dec 2026". Parsed by parts: never new Date("YYYY-MM-DD") (UTC shift). */
export function formatDate(ymd: string | null | undefined): string {
  if (!ymd) return "—";
  const [y, m, d] = ymd.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

/** "YYYY-MM-DD" → "Sat, 12 Dec". */
export function formatDay(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  return `${DAYS[new Date(y, m - 1, d).getDay()]}, ${d} ${MONTHS[m - 1]}`;
}

/** Today in India as YYYY-MM-DD (vendors and events are in IST). */
export function todayIST(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}
