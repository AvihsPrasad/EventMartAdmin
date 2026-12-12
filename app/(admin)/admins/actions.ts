"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { requireAdmin } from "@/lib/server/admin";
import { sql } from "@/lib/server/db";
import { notifyAdmin, notifyAdmins } from "@/lib/notify";

export type Result = { ok: true; tempPassword?: string } | { ok: false; error: string };

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
const tempPassword = () => Array.from(randomBytes(20), (b) => ALPHABET[b % ALPHABET.length]).join("");

/** Super admin only, and every call re-checks the caller's own password (step-up). */
async function stepUp(myPassword: unknown) {
  const me = await requireAdmin({ role: "super_admin" });
  if (typeof myPassword !== "string" || !myPassword) return { me, error: "Enter your own password to confirm" };
  const [acc] = (await sql`SELECT password FROM admin_accounts WHERE "userId" = ${me.id} AND "providerId" = 'credential'`) as { password: string }[];
  const ctx = await auth.$context;
  const ok = acc?.password ? await ctx.password.verify({ hash: acc.password, password: myPassword }) : false;
  return { me, error: ok ? null : "Your password is incorrect" };
}

const audit = (actorId: string, action: string, targetId: string, after?: object) =>
  sql`INSERT INTO audit_log (actor_id, actor_type, action, entity, entity_id, after)
      VALUES (${actorId}, 'admin', ${action}, 'admin_user', ${targetId}, ${after ? JSON.stringify(after) : null}::jsonb)`;

const Create = z.object({
  email: z.email("Enter a valid email").max(200).transform((e) => e.trim().toLowerCase()),
  name: z.string().trim().min(2, "Enter the person’s name").max(100),
  role: z.enum(["super_admin", "admin", "support"]),
  myPassword: z.string().max(128),
}).strict();

export async function createAdmin(input: unknown): Promise<Result> {
  const parsed = Create.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the form" };
  const { me, error } = await stepUp(parsed.data.myPassword);
  if (error) return { ok: false, error };
  const { email, name, role } = parsed.data;
  const [exists] = await sql`SELECT 1 FROM admin_users WHERE email = ${email}`;
  if (exists) return { ok: false, error: "An admin with that email already exists" };

  const temp = tempPassword();
  const ctx = await auth.$context;
  const user = await ctx.internalAdapter.createUser({ email, name, emailVerified: true }, { method: "admin" });
  await ctx.internalAdapter.linkAccount({ userId: user.id, providerId: "credential", accountId: user.id, password: await ctx.password.hash(temp) });
  await sql.transaction([
    sql`UPDATE admin_users SET role = ${role}, status = 'active', "mustChangePassword" = true WHERE id = ${user.id}`,
    audit(me.id, "admin.create", user.id, { email, role }),
  ]);
  await notifyAdmins({ kind: "admin.create", title: `New ${role.replace("_", " ")}: ${name}`, body: `${email}, added by ${me.name}.`, link: "/admins" }, ["super_admin"]);
  revalidatePath("/admins");
  return { ok: true, tempPassword: temp };
}

const Act = z.object({
  id: z.string().min(1).max(64),
  op: z.enum(["disable", "enable", "reset_password", "reset_2fa", "set_role"]),
  role: z.enum(["super_admin", "admin", "support"]).optional(),
  myPassword: z.string().max(128),
}).strict();

/**
 * disable / enable: blocks sign-in and ends sessions.
 * reset_password: new temporary password, must change on next sign-in, sessions ended.
 * reset_2fa: removes their authenticator; they set it up again on next sign-in (use only after verifying who they are).
 */
export async function adminAction(input: unknown): Promise<Result> {
  const parsed = Act.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid request" };
  const { me, error } = await stepUp(parsed.data.myPassword);
  if (error) return { ok: false, error };
  const { id, op, role } = parsed.data;
  if (id === me.id) return { ok: false, error: "You can’t change your own account here. Ask another super admin." };
  const [target] = (await sql`SELECT id, name, role, status FROM admin_users WHERE id = ${id}`) as { id: string; name: string; role: string; status: string }[];
  if (!target) return { ok: false, error: "Admin not found" };

  // Never leave the system without an active super admin.
  if ((op === "disable" || (op === "set_role" && role !== "super_admin")) && target.role === "super_admin") {
    const [{ n }] = (await sql`SELECT count(*)::int AS n FROM admin_users WHERE role = 'super_admin' AND status = 'active' AND id <> ${id}`) as { n: number }[];
    if (n === 0) return { ok: false, error: "This is the last active super admin" };
  }

  const endSessions = sql`DELETE FROM admin_sessions WHERE "userId" = ${id}`;
  let temp: string | undefined;
  switch (op) {
    case "disable":
      await sql.transaction([sql`UPDATE admin_users SET status = 'disabled', "updatedAt" = now() WHERE id = ${id}`, endSessions, audit(me.id, "admin.disable", id)]);
      break;
    case "enable":
      await sql.transaction([sql`UPDATE admin_users SET status = 'active', "updatedAt" = now() WHERE id = ${id}`, audit(me.id, "admin.enable", id)]);
      break;
    case "set_role":
      if (!role) return { ok: false, error: "Pick a role" };
      await sql.transaction([
        sql`UPDATE admin_users SET role = ${role}, "updatedAt" = now() WHERE id = ${id}`,
        audit(me.id, "admin.role", id, { role }),
      ]);
      break;
    case "reset_password": {
      temp = tempPassword();
      const hash = await (await auth.$context).password.hash(temp);
      await sql.transaction([
        sql`UPDATE admin_accounts SET password = ${hash}, "updatedAt" = now() WHERE "userId" = ${id} AND "providerId" = 'credential'`,
        sql`UPDATE admin_users SET "mustChangePassword" = true, "updatedAt" = now() WHERE id = ${id}`,
        endSessions,
        audit(me.id, "admin.reset_password", id),
      ]);
      break;
    }
    case "reset_2fa":
      await sql.transaction([
        sql`DELETE FROM admin_two_factors WHERE "userId" = ${id}`,
        sql`UPDATE admin_users SET "twoFactorEnabled" = false, "updatedAt" = now() WHERE id = ${id}`,
        endSessions,
        audit(me.id, "admin.reset_2fa", id),
      ]);
      break;
  }
  await notifySecurity(me, target, op, role);
  revalidatePath("/admins");
  return { ok: true, tempPassword: temp };
}

/** A5: the affected admin and every super admin hear about security changes. */
async function notifySecurity(me: { id: string; name: string }, target: { id: string; name: string }, op: string, role?: string) {
  const what: Record<string, [string, string]> = {
    disable: ["Admin disabled", `${target.name}’s account was disabled by ${me.name}.`],
    enable: ["Admin re-enabled", `${target.name}’s account was re-enabled by ${me.name}.`],
    set_role: ["Admin role changed", `${me.name} changed ${target.name}’s role to ${role?.replace("_", " ")}.`],
    reset_password: ["Admin password reset", `${me.name} reset ${target.name}’s password. They must set a new one at next sign-in.`],
    reset_2fa: ["Two-step verification reset", `${me.name} reset ${target.name}’s two-step verification.`],
  };
  const [title, body] = what[op] ?? ["Admin account changed", `${me.name} changed ${target.name}’s account.`];
  await notifyAdmins({ kind: `admin.${op}`, title, body, link: "/admins" }, ["super_admin"]);
  // The affected admin (a disabled account can't see it until re-enabled, but it's kept for the record).
  await notifyAdmin(target.id, { kind: `admin.${op}`, title: `Your admin account: ${title.toLowerCase()}`, body: body.replace(`${target.name}’s`, "your") });
}
