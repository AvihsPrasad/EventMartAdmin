// In-app notifications (the bell) + customer push, for the admin app.
// No "server-only" import: lib/auth.ts (also loaded by scripts) uses it. Never import from client components.
import { neon } from "@neondatabase/serverless";

const sql = neon(process.env.DATABASE_URL!);

export type Note = { kind: string; title: string; body?: string | null; link?: string | null; key?: string | null };
type AdminRole = "super_admin" | "admin" | "support";

/** Never let a notification failure break the action that triggered it. */
async function safely(what: string, run: () => Promise<unknown>) {
  try {
    await run();
  } catch (e) {
    console.error(`Notification failed (${what}):`, e instanceof Error ? e.message : e);
  }
}

/** Every linked member of a business (owners and staff). */
export const notifyVendor = (vendorId: number, n: Note) =>
  safely(n.kind, () => sql`
    INSERT INTO notifications (recipient_type, recipient_id, vendor_id, kind, title, body, link, dedupe_key)
    SELECT 'vendor_user', m.vendor_user_id::text, ${vendorId}::int, ${n.kind}, ${n.title}, ${n.body ?? null}::text, ${n.link ?? null}::text, ${n.key ?? null}::text
    FROM vendor_members m WHERE m.vendor_id = ${vendorId}::int AND m.vendor_user_id IS NOT NULL
    ON CONFLICT (recipient_type, recipient_id, dedupe_key) DO NOTHING`);

/** One person in the vendor portal (vendor_users.id), e.g. a reply to their own support message. */
export const notifyVendorUser = (vendorUserId: number, vendorId: number | null, n: Note) =>
  safely(n.kind, () => sql`
    INSERT INTO notifications (recipient_type, recipient_id, vendor_id, kind, title, body, link, dedupe_key)
    VALUES ('vendor_user', ${String(vendorUserId)}, ${vendorId}::int, ${n.kind}, ${n.title}, ${n.body ?? null}::text, ${n.link ?? null}::text, ${n.key ?? null}::text)
    ON CONFLICT (recipient_type, recipient_id, dedupe_key) DO NOTHING`);

/** Active admins, optionally only some roles. */
export const notifyAdmins = (n: Note, roles?: AdminRole[]) =>
  safely(n.kind, () => sql`
    INSERT INTO notifications (recipient_type, recipient_id, kind, title, body, link, dedupe_key)
    SELECT 'admin', id, ${n.kind}, ${n.title}, ${n.body ?? null}::text, ${n.link ?? null}::text, ${n.key ?? null}::text
    FROM admin_users WHERE status = 'active' AND (${roles ?? null}::text[] IS NULL OR role = ANY(${roles ?? null}::text[]))
    ON CONFLICT (recipient_type, recipient_id, dedupe_key) DO NOTHING`);

/** One admin. */
export const notifyAdmin = (adminId: string, n: Note) =>
  safely(n.kind, () => sql`
    INSERT INTO notifications (recipient_type, recipient_id, kind, title, body, link, dedupe_key)
    VALUES ('admin', ${adminId}, ${n.kind}, ${n.title}, ${n.body ?? null}::text, ${n.link ?? null}::text, ${n.key ?? null}::text)
    ON CONFLICT (recipient_type, recipient_id, dedupe_key) DO NOTHING`);

// ---------------------------------------------------------------------------------------------------------
// Customer push (mirrors newEMApple/lib/server/push.ts): Expo push to the customer's devices, deduped through
// notification_log. Honours the customer's topic switches when CUSTOMER_CLERK_SECRET_KEY (the customer Clerk
// app's secret) is set; otherwise uses the defaults (bookings/payments/reminders on, offers off).

type PushCategory = "bookings" | "payments" | "reminders" | "offers";
const DEFAULT_ON: Record<PushCategory, boolean> = { bookings: true, payments: true, reminders: true, offers: false };
export type CustomerPush = { category: PushCategory; title: string; body: string; key: string; bookingId?: number };

async function wants(userId: string, category: PushCategory) {
  const secret = process.env.CUSTOMER_CLERK_SECRET_KEY;
  if (!secret) return DEFAULT_ON[category];
  try {
    const r = await fetch(`https://api.clerk.com/v1/users/${encodeURIComponent(userId)}`, { headers: { Authorization: `Bearer ${secret}` } });
    if (!r.ok) return DEFAULT_ON[category];
    const prefs = ((await r.json()) as { unsafe_metadata?: { notificationPrefs?: Partial<Record<PushCategory, boolean>> } }).unsafe_metadata?.notificationPrefs;
    return prefs?.[category] ?? DEFAULT_ON[category];
  } catch {
    return DEFAULT_ON[category];
  }
}

/** Tells super admins (at most once a day) that customer push is failing. Scenario A8. */
export const reportPushProblem = (detail: string) =>
  notifyAdmins(
    {
      kind: "system.push_failed",
      title: "Customer push notifications are failing",
      body: detail.slice(0, 300),
      key: `push-problem-${new Date().toISOString().slice(0, 10)}`,
    },
    ["super_admin"],
  );

export async function pushToCustomer(userId: string, msg: CustomerPush): Promise<number> {
  let sent = 0;
  await safely(msg.key, async () => {
    const [seen] = await sql`SELECT 1 FROM notification_log WHERE key = ${msg.key}`;
    if (seen || !(await wants(userId, msg.category))) return;
    const tokens = (await sql`SELECT token FROM push_tokens WHERE user_clerk_id = ${userId}`).map((r) => r.token as string);
    if (!tokens.length) return;
    const res = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...(process.env.EXPO_ACCESS_TOKEN ? { Authorization: `Bearer ${process.env.EXPO_ACCESS_TOKEN}` } : {}),
      },
      body: JSON.stringify(
        tokens.map((to) => ({
          to,
          title: msg.title,
          body: msg.body,
          sound: "default",
          priority: "high",
          channelId: "default",
          data: { category: msg.category, ...(msg.bookingId ? { bookingId: msg.bookingId } : {}) },
        })),
      ),
    });
    if (!res.ok) {
      await reportPushProblem(`Expo push service answered HTTP ${res.status}.`);
      return;
    }
    const tickets = ((await res.json()) as { data?: { status: string; details?: { error?: string }; message?: string }[] }).data ?? [];
    const dead: string[] = [];
    const errors = new Set<string>();
    tickets.forEach((t, i) => {
      if (t.status === "ok") sent++;
      else if (t.details?.error === "DeviceNotRegistered") dead.push(tokens[i]);
      else errors.add(t.details?.error ?? t.message ?? "unknown");
    });
    if (dead.length) await sql`DELETE FROM push_tokens WHERE token = ANY(${dead})`;
    if (errors.size) {
      await reportPushProblem(
        errors.has("InvalidCredentials")
          ? "Push credentials are missing in Expo (InvalidCredentials). Upload the Android FCM key / iOS APNs key."
          : `Expo rejected some messages: ${[...errors].join(", ")}.`,
      );
    }
    if (sent) {
      await sql`INSERT INTO notification_log (key, user_clerk_id, category, title, tokens_sent)
                VALUES (${msg.key}, ${userId}, ${msg.category}, ${msg.title}, ${sent}) ON CONFLICT (key) DO NOTHING`;
    }
  });
  return sent;
}
