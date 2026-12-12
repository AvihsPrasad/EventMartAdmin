"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/server/admin";
import { sql } from "@/lib/server/db";
import { notifyAdmins, notifyVendor, pushToCustomer } from "@/lib/notify";

export type Result = { ok: true } | { ok: false; error: string };

/** Allowed moves: what each status may become, and whether a reason is required. */
const TRANSITIONS: Record<string, Partial<Record<string, { reason: boolean; action: string }>>> = {
  pending: { alive: { reason: false, action: "business.approve" }, inactive: { reason: true, action: "business.reject" } },
  alive: { suspended: { reason: true, action: "business.suspend" } },
  suspended: { alive: { reason: false, action: "business.reactivate" } },
  inactive: { alive: { reason: false, action: "business.reactivate" } },
};

const Input = z
  .object({
    id: z.number().int().positive(),
    from: z.enum(["pending", "alive", "suspended", "inactive"]),
    to: z.enum(["alive", "suspended", "inactive"]),
    reason: z.string().trim().max(500).optional(),
  })
  .strict();

/** Approve / reject / suspend / reactivate a business. Admin role or higher; every change is audited. */
export async function setBusinessStatus(input: unknown): Promise<Result> {
  const admin = await requireAdmin({ role: "admin" });
  const parsed = Input.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid request" };
  const { id, from, to, reason } = parsed.data;

  const rule = TRANSITIONS[from]?.[to];
  if (!rule) return { ok: false, error: "That change isn’t allowed" };
  if (rule.reason && (!reason || reason.length < 5)) return { ok: false, error: "Give a reason (at least 5 characters). The business owner will see it." };

  // Conditional update: fails if someone else changed the status meanwhile (no lost updates).
  // One statement: the update only matches if the status is still `from` (no lost updates),
  // and the audit row is written only when the update happened.
  const updated = await sql`
    WITH u AS (UPDATE vendors SET status = ${to} WHERE v_id = ${id} AND status = ${from} RETURNING v_id)
    INSERT INTO audit_log (actor_id, actor_type, vendor_id, action, entity, entity_id, before, after)
    SELECT ${admin.id}, 'admin', u.v_id, ${rule.action}, 'vendor', u.v_id::text,
           ${JSON.stringify({ status: from })}::jsonb, ${JSON.stringify({ status: to, reason: reason || undefined })}::jsonb
    FROM u RETURNING id`;
  if (updated.length === 0) return { ok: false, error: "This business changed in the meantime. Refresh and try again." };
  await notifyDecision(id, rule.action, reason, String(updated[0].id), admin.name);

  revalidatePath("/businesses");
  revalidatePath("/dashboard");
  return { ok: true };
}

/** "reason" → "reason." unless it already ends with . ! or ? */
const sentence = (t?: string) => { const x = (t ?? "").trim(); return /[.!?]$/.test(x) ? x : `${x}.`; };

const VENDOR_NOTE: Record<string, (name: string, reason?: string) => { title: string; body: string }> = {
  "business.approve": (n) => ({ title: `${n} is approved and live 🎉`, body: "Customers can now find and book it in the EventMart app." }),
  "business.reject": (n, r) => ({ title: `${n} wasn’t approved`, body: `Reason: ${sentence(r)} Update the details and contact EventMart support to be reviewed again.` }),
  "business.suspend": (n, r) => ({ title: `${n} is suspended`, body: `Reason: ${sentence(r)} Customers can’t book it. Existing bookings stay visible to you and the customer.` }),
  "business.reactivate": (n) => ({ title: `${n} is live again`, body: "Customers can find and book it in the app again." }),
};

/** V8–V10 (vendor bell) and C4 (push to customers with upcoming bookings when suspended / reactivated). */
async function notifyDecision(vendorId: number, action: string, reason: string | undefined, auditId: string, adminName: string) {
  const [v] = (await sql`SELECT trim(brandname) AS name FROM vendors WHERE v_id = ${vendorId}`) as { name: string }[];
  if (!v) return;
  const note = VENDOR_NOTE[action]?.(v.name, reason);
  if (note) await notifyVendor(vendorId, { kind: action, ...note, link: `/business/${vendorId}`, key: `status-${auditId}` });

  if (action === "business.suspend" || action === "business.reactivate") {
    const bookings = (await sql`
      SELECT id, user_clerk_id, to_char(event_date, 'DD Mon YYYY') AS day FROM bookings
      WHERE vendor_id = ${vendorId} AND status = 'confirmed' AND event_date >= current_date
        AND source = 'app' AND user_clerk_id IS NOT NULL`) as { id: number; user_clerk_id: string; day: string }[];
    for (const b of bookings) {
      await pushToCustomer(b.user_clerk_id, {
        category: "bookings",
        bookingId: b.id,
        key: `booking-${b.id}-${action === "business.suspend" ? "vendor-suspended" : "vendor-reactivated"}-${auditId}`,
        ...(action === "business.suspend"
          ? { title: "There’s an issue with your booking", body: `${v.name} (${b.day}) is temporarily unavailable on EventMart. We’ll contact you about your booking.` }
          : { title: "Your booking is back on track", body: `${v.name} is available again. Your booking for ${b.day} stands.` }),
      });
    }
    if (action === "business.suspend" && bookings.length) {
      await notifyAdmins({
        kind: "business.suspended_with_bookings",
        title: `${v.name} has ${bookings.length} upcoming booking${bookings.length === 1 ? "" : "s"}`,
        body: `Suspended by ${adminName}. Customers were notified; follow up with each of them.`,
        link: `/bookings?vendor=${vendorId}`,
        key: `suspended-bookings-${auditId}`,
      }, ["super_admin", "admin"]);
    }
  }
}
