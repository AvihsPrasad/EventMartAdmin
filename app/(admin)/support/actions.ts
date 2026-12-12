"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/server/admin";
import { sql } from "@/lib/server/db";
import { notifyVendorUser } from "@/lib/notify";

export type Result = { ok: true } | { ok: false; error: string };

// Support inbox: messages vendors send from the portal's Help page. Replying / resolving is a change, so it needs the
// admin role ("support" is view-only, see CLAUDE.md). The reply reaches only the person who wrote in (bell + Help page).

const Reply = z
  .object({
    id: z.number().int().positive(),
    reply: z.string().trim().min(2, "Write a reply").max(3000, "Keep the reply under 3000 characters"),
    resolve: z.boolean(),
  })
  .strict();

const audit = (adminId: string, vendorId: number | null, action: string, id: number, before: unknown, after: unknown) => sql`
  INSERT INTO audit_log (actor_id, actor_type, vendor_id, action, entity, entity_id, before, after)
  VALUES (${adminId}, 'admin', ${vendorId}, ${action}, 'support_request', ${String(id)}, ${JSON.stringify(before)}::jsonb, ${JSON.stringify(after)}::jsonb)`;

/** Answer a support message (optionally closing it). Replacing an earlier reply is allowed; the vendor is told again. */
export async function replySupport(input: unknown): Promise<Result> {
  const admin = await requireAdmin({ role: "admin" });
  const p = Reply.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Invalid request" };
  const { id, reply, resolve } = p.data;

  const [before] = await sql`SELECT vendor_id, vendor_user_id, subject, status, reply FROM support_requests WHERE id = ${id}`;
  if (!before) return { ok: false, error: "This message no longer exists." };

  await sql.transaction([
    sql`UPDATE support_requests
        SET reply = ${reply}, replied_at = now(), replied_by = ${admin.id},
            status = CASE WHEN ${resolve} THEN 'resolved' ELSE status END,
            resolved_at = CASE WHEN ${resolve} THEN now() ELSE resolved_at END,
            resolved_by = CASE WHEN ${resolve} THEN ${admin.id} ELSE resolved_by END
        WHERE id = ${id}`,
    audit(admin.id, before.vendor_id, "support.reply", id, { status: before.status, replied: !!before.reply }, { status: resolve ? "resolved" : before.status }),
  ]);

  await notifyVendorUser(before.vendor_user_id, before.vendor_id, {
    kind: "support.reply",
    title: `EventMart support replied: ${before.subject}`,
    body: reply.length > 280 ? `${reply.slice(0, 280)}…` : reply,
    link: `/help#msg-${id}`,
    key: `support-reply-${id}-${Date.now()}`,
  });

  revalidatePath("/support");
  return { ok: true };
}

/** Close or reopen without replying. Closing tells the vendor; reopening is internal. */
export async function setSupportStatus(input: unknown): Promise<Result> {
  const admin = await requireAdmin({ role: "admin" });
  const p = z.object({ id: z.number().int().positive(), status: z.enum(["open", "resolved"]) }).strict().safeParse(input);
  if (!p.success) return { ok: false, error: "Invalid request" };
  const { id, status } = p.data;

  const [before] = await sql`SELECT vendor_id, vendor_user_id, subject, status FROM support_requests WHERE id = ${id}`;
  if (!before) return { ok: false, error: "This message no longer exists." };
  if (before.status === status) return { ok: true };

  await sql.transaction([
    sql`UPDATE support_requests
        SET status = ${status},
            resolved_at = CASE WHEN ${status} = 'resolved' THEN now() ELSE NULL END,
            resolved_by = CASE WHEN ${status} = 'resolved' THEN ${admin.id} ELSE NULL END
        WHERE id = ${id}`,
    audit(admin.id, before.vendor_id, status === "resolved" ? "support.resolve" : "support.reopen", id, { status: before.status }, { status }),
  ]);

  if (status === "resolved") {
    await notifyVendorUser(before.vendor_user_id, before.vendor_id, {
      kind: "support.resolved",
      title: `Your support message was resolved`,
      body: `“${before.subject}” is marked resolved. Write in again from Help if you still need something.`,
      link: `/help#msg-${id}`,
      key: `support-resolved-${id}-${Date.now()}`,
    });
  }

  revalidatePath("/support");
  return { ok: true };
}
