import "server-only";
import { sql } from "@/lib/server/db";

// Data for the Overview dashboard. "Booking value" = sum of bookings.total for bookings that are not cancelled,
// bucketed by when they were booked (IST). Event-day views use event_date instead.

export type Range = "weekly" | "monthly" | "yearly";
export const RANGES: Record<Range, { unit: "week" | "month" | "year"; count: number; label: string }> = {
  weekly: { unit: "week", count: 12, label: "Weekly" },
  monthly: { unit: "month", count: 12, label: "Monthly" },
  yearly: { unit: "year", count: 5, label: "Yearly" },
};

export type Bucket = { start: string; value: number; count: number };
export type ValueSeries = { buckets: Bucket[]; total: number; previous: number };

/** Booking value per week / month / year (last N buckets incl. the current one) + the window before it. */
export async function bookingValueSeries(range: Range): Promise<ValueSeries> {
  const { unit, count } = RANGES[range];
  const rows = (await sql`
    WITH now_ist AS (SELECT (now() AT TIME ZONE 'Asia/Kolkata') AS t),
    s AS (
      SELECT generate_series(date_trunc(${unit}, t) - (${count - 1} * ('1 ' || ${unit})::interval), date_trunc(${unit}, t), ('1 ' || ${unit})::interval) AS b
      FROM now_ist
    )
    SELECT to_char(s.b, 'YYYY-MM-DD') AS start, coalesce(sum(bk.total), 0)::float AS value, count(bk.id)::int AS count
    FROM s LEFT JOIN bookings bk
      ON date_trunc(${unit}, bk.created_at AT TIME ZONE 'Asia/Kolkata') = s.b AND bk.status <> 'cancelled'
    GROUP BY s.b ORDER BY s.b`) as Bucket[];
  const [{ previous }] = (await sql`
    WITH w AS (
      SELECT date_trunc(${unit}, now() AT TIME ZONE 'Asia/Kolkata') - (${count - 1} * ('1 ' || ${unit})::interval) AS start
    )
    SELECT coalesce(sum(total), 0)::float AS previous FROM bookings, w
    WHERE status <> 'cancelled'
      AND created_at AT TIME ZONE 'Asia/Kolkata' >= w.start - (${count} * ('1 ' || ${unit})::interval)
      AND created_at AT TIME ZONE 'Asia/Kolkata' < w.start`) as { previous: number }[];
  return { buckets: rows, total: rows.reduce((a, b) => a + b.value, 0), previous };
}

export type CalendarDay = { date: string; events: number; value: number };
export type CalendarMonth = { month: string; days: CalendarDay[]; value: number; previousValue: number; events: number };

/** Confirmed events per day of a month (by event date) + that month's event value vs the month before. */
export async function eventCalendar(month: string): Promise<CalendarMonth> {
  const first = `${month}-01`;
  const days = (await sql`
    SELECT to_char(event_date, 'YYYY-MM-DD') AS date, count(*)::int AS events, sum(total)::float AS value
    FROM bookings
    WHERE status = 'confirmed' AND event_date >= ${first}::date AND event_date < (${first}::date + interval '1 month')
    GROUP BY event_date`) as CalendarDay[];
  const [{ prev }] = (await sql`
    SELECT coalesce(sum(total), 0)::float AS prev FROM bookings
    WHERE status = 'confirmed' AND event_date >= (${first}::date - interval '1 month') AND event_date < ${first}::date`) as { prev: number }[];
  return {
    month,
    days,
    value: days.reduce((a, d) => a + d.value, 0),
    events: days.reduce((a, d) => a + d.events, 0),
    previousValue: prev,
  };
}

export type CategoryWindow = "30" | "90" | "all";
export const CATEGORY_WINDOWS: Record<CategoryWindow, string> = { "30": "Last 30 days", "90": "Last 90 days", all: "All time" };
export type CategorySlice = { name: string; value: number; count: number };

/** Booking value by vendor category; top 5 + "Other" (fixed colour order is assigned by the chart). */
export async function valueByCategory(win: CategoryWindow): Promise<CategorySlice[]> {
  const days = win === "all" ? null : Number(win);
  const rows = (await sql`
    SELECT c.title AS name, sum(b.total)::float AS value, count(*)::int AS count
    FROM bookings b JOIN vendors v ON v.v_id = b.vendor_id JOIN category c ON c.id = v.cat_id
    WHERE b.status <> 'cancelled' AND (${days}::int IS NULL OR b.created_at >= now() - make_interval(days => ${days}::int))
    GROUP BY c.title ORDER BY value DESC`) as CategorySlice[];
  if (rows.length <= 6) return rows;
  const rest = rows.slice(5);
  return [...rows.slice(0, 5), { name: "Other", value: rest.reduce((a, r) => a + r.value, 0), count: rest.reduce((a, r) => a + r.count, 0) }];
}

export type Glance = {
  pending: number;
  oldestPendingDays: number | null;
  upcoming7: number;
  upcomingAll: number;
  cancelled30: number;
  vendorCancelled30: number;
  newBookings7: number;
  live: number;
  businesses: number;
};

export async function glance(): Promise<Glance> {
  const [g] = (await sql`
    SELECT
      (SELECT count(*)::int FROM vendors WHERE status = 'pending') AS pending,
      (SELECT floor(extract(epoch FROM now() - min(created_at)) / 86400)::int FROM vendors WHERE status = 'pending') AS "oldestPendingDays",
      (SELECT count(*)::int FROM bookings WHERE status = 'confirmed' AND event_date BETWEEN current_date AND current_date + 6) AS upcoming7,
      (SELECT count(*)::int FROM bookings WHERE status = 'confirmed' AND event_date >= current_date) AS "upcomingAll",
      (SELECT count(*)::int FROM bookings WHERE status = 'cancelled' AND cancelled_at > now() - interval '30 days') AS cancelled30,
      (SELECT count(*)::int FROM bookings WHERE status = 'cancelled' AND cancelled_by = 'vendor' AND cancelled_at > now() - interval '30 days') AS "vendorCancelled30",
      (SELECT count(*)::int FROM bookings WHERE created_at > now() - interval '7 days') AS "newBookings7",
      (SELECT count(*)::int FROM vendors WHERE status = 'alive' AND NOT coalesce(is_demo, false)) AS live,
      (SELECT count(*)::int FROM vendors WHERE NOT coalesce(is_demo, false)) AS businesses`) as Glance[];
  return g;
}

export type AttentionItem = {
  kind: "review" | "suspended" | "cancelled";
  id: string;
  date: string; // YYYY-MM-DD (IST)
  title: string;
  who: string | null;
  amount: number | null;
  href: string;
};

/** What an admin should look at: businesses waiting for review, suspended ones, and recent vendor cancellations. */
export async function needsAttention(limit = 4): Promise<AttentionItem[]> {
  const rows = (await sql`
    (SELECT 'review' AS kind, v.v_id::text AS id, to_char(v.created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS date,
            trim(v.brandname) AS title, v.city AS who, NULL::float AS amount,
            '/businesses?status=pending&q=' || v.v_id AS href, v.created_at AS at, 1 AS prio
     FROM vendors v WHERE v.status = 'pending')
    UNION ALL
    (SELECT 'cancelled', b.ref, to_char(b.cancelled_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD'),
            trim(v.brandname), b.ref, b.total::float,
            '/bookings?tab=cancelled&q=' || b.ref, b.cancelled_at, 2
     FROM bookings b JOIN vendors v ON v.v_id = b.vendor_id
     WHERE b.status = 'cancelled' AND b.cancelled_by = 'vendor' AND b.cancelled_at > now() - interval '30 days')
    UNION ALL
    (SELECT 'suspended', v.v_id::text, to_char(coalesce(
              (SELECT max(a.created_at) FROM audit_log a WHERE a.vendor_id = v.v_id AND a.action = 'business.suspend'), v.created_at)
              AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD'),
            trim(v.brandname), v.city, NULL::float,
            '/businesses?status=suspended&q=' || v.v_id, v.created_at, 3
     FROM vendors v WHERE v.status = 'suspended')
    ORDER BY prio, at
    LIMIT ${limit}`) as (AttentionItem & { at: string; prio: number })[];
  return rows.map(({ kind, id, date, title, who, amount, href }) => ({ kind, id, date, title, who, amount, href }));
}
