import "server-only";
import { sql } from "@/lib/server/db";
import { notifyAdmins } from "@/lib/notify";

export type InboxItem = { id: string; kind: string; title: string; body: string | null; link: string | null; read: boolean; at: string };

/** Latest notifications for one admin + unread count. */
export async function inbox(adminId: string, limit = 30): Promise<{ unread: number; items: InboxItem[] }> {
  const [items, [{ unread }]] = (await Promise.all([
    sql`SELECT id::text, kind, title, body, link, read_at IS NOT NULL AS read, created_at AS at
        FROM notifications WHERE recipient_type = 'admin' AND recipient_id = ${adminId}
        ORDER BY created_at DESC LIMIT ${limit}`,
    sql`SELECT count(*)::int AS unread FROM notifications WHERE recipient_type = 'admin' AND recipient_id = ${adminId} AND read_at IS NULL`,
  ])) as [InboxItem[], { unread: number }[]];
  return { unread, items };
}

export async function markAllRead(adminId: string) {
  await sql`UPDATE notifications SET read_at = now() WHERE recipient_type = 'admin' AND recipient_id = ${adminId} AND read_at IS NULL`;
}

/** Marks one as read and returns where it points (only the owner's own notifications). */
export async function openNotification(adminId: string, id: string): Promise<string | null> {
  if (!/^\d{1,18}$/.test(id)) return null;
  const [row] = (await sql`
    UPDATE notifications SET read_at = coalesce(read_at, now())
    WHERE id = ${id}::bigint AND recipient_type = 'admin' AND recipient_id = ${adminId}
    RETURNING link`) as { link: string | null }[];
  return row ? (row.link ?? "/dashboard") : null;
}

let lastOverdueCheck = 0;
/** A2: businesses waiting for review over 48 h. Checked lazily (at most every 10 min per server) instead of a cron. */
export async function checkOverdueReviews() {
  if (Date.now() - lastOverdueCheck < 10 * 60_000) return;
  lastOverdueCheck = Date.now();
  try {
    const rows = (await sql`
      SELECT v_id, trim(brandname) AS name, floor(extract(epoch FROM now() - created_at) / 3600)::int AS hours
      FROM vendors WHERE status = 'pending' AND created_at < now() - interval '48 hours'`) as { v_id: number; name: string; hours: number }[];
    for (const v of rows) {
      await notifyAdmins(
        {
          kind: "business.review_overdue",
          title: `${v.name} has waited ${Math.floor(v.hours / 24)} days for review`,
          body: "Approve or reject it so the owner knows where they stand.",
          link: `/businesses?status=pending&q=${v.v_id}`,
          key: `review-overdue-${v.v_id}`,
        },
        ["super_admin", "admin"],
      );
    }
  } catch (e) {
    console.error("Overdue review check failed:", e instanceof Error ? e.message : e);
  }
}
