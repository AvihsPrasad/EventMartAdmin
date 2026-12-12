"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { sql } from "@/lib/server/db";
import { getAdmin, requireAdmin } from "@/lib/server/admin";

export type Result = { ok: true } | { ok: false; error: string };

const Change = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password").max(128),
    newPassword: z.string().min(14, "Use at least 14 characters").max(128),
    confirm: z.string(),
  })
  .strict()
  .refine((v) => v.newPassword === v.confirm, { message: "The new passwords don’t match", path: ["confirm"] })
  .refine((v) => v.newPassword !== v.currentPassword, { message: "Choose a password different from the current one", path: ["newPassword"] });

/** First-login (or any) password change. Signs out other sessions and clears the must-change flag. */
export async function changePassword(input: unknown): Promise<Result> {
  const admin = await requireAdmin({ setup: true });
  const parsed = Change.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the form" };
  try {
    await auth.api.changePassword({
      body: { currentPassword: parsed.data.currentPassword, newPassword: parsed.data.newPassword, revokeOtherSessions: true },
      headers: await headers(),
    });
  } catch (e) {
    const status = (e as { statusCode?: number; status?: number }).statusCode ?? (e as { status?: number }).status;
    return { ok: false, error: status === 429 ? "Too many attempts. Wait a few minutes." : "Current password is incorrect, or the new one isn’t allowed." };
  }
  await sql.transaction([
    sql`UPDATE admin_users SET "mustChangePassword" = false, "updatedAt" = now() WHERE id = ${admin.id}`,
    sql`INSERT INTO audit_log (actor_id, actor_type, action, entity, entity_id) VALUES (${admin.id}, 'admin', 'admin.password_change', 'admin_user', ${admin.id})`,
  ]);
  return { ok: true };
}

/** Called after the client confirms the first TOTP code; records it once 2FA is really on. */
export async function recordTwoFactorEnabled(): Promise<Result> {
  const admin = await getAdmin();
  if (!admin) return { ok: false, error: "Signed out" };
  if (!admin.twoFactorEnabled) return { ok: false, error: "Two-step verification is not enabled yet" };
  await sql`INSERT INTO audit_log (actor_id, actor_type, action, entity, entity_id) VALUES (${admin.id}, 'admin', 'admin.2fa_enabled', 'admin_user', ${admin.id})`;
  return { ok: true };
}
