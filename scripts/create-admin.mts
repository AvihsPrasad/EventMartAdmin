// Creates an admin account with a one-time temporary password (public sign-up is disabled).
// The new admin must replace the password and set up two-step verification on first sign-in.
//
// Usage: npx tsx --env-file=.env.local scripts/create-admin.mts --email a@b.com --name "Full Name" [--role super_admin|admin|support]
//        npx tsx --env-file=.env.local scripts/create-admin.mts --list
//        npx tsx --env-file=.env.local scripts/create-admin.mts --disable a@b.com
import { randomBytes } from "node:crypto";
import { parseArgs } from "node:util";
import { neon } from "@neondatabase/serverless";
import { auth } from "../lib/auth.ts";

const { values } = parseArgs({
  options: {
    email: { type: "string" },
    name: { type: "string" },
    role: { type: "string", default: "admin" },
    list: { type: "boolean" },
    disable: { type: "string" },
  },
});
const sql = neon(process.env.DATABASE_URL!);

if (values.list) {
  console.table(
    await sql`SELECT email, name, role, status, coalesce("twoFactorEnabled", false) AS "2fa", "mustChangePassword" AS "mustChange", to_char("createdAt", 'YYYY-MM-DD') AS created FROM admin_users ORDER BY "createdAt"`,
  );
  process.exit(0);
}

if (values.disable) {
  const email = values.disable.trim().toLowerCase();
  const [u] = await sql`UPDATE admin_users SET status = 'disabled', "updatedAt" = now() WHERE email = ${email} RETURNING id`;
  if (!u) {
    console.error(`No admin with email ${email}`);
    process.exit(1);
  }
  await sql.transaction([
    sql`DELETE FROM admin_sessions WHERE "userId" = ${u.id}`,
    sql`INSERT INTO audit_log (actor_id, actor_type, action, entity, entity_id) VALUES ('script:create-admin', 'system', 'admin.disable', 'admin_user', ${u.id})`,
  ]);
  console.log(`Disabled ${email} and signed out all its sessions.`);
  process.exit(0);
}

const email = values.email?.trim().toLowerCase();
const name = values.name?.trim();
const role = values.role!;
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !name || !["super_admin", "admin", "support"].includes(role)) {
  console.error('Usage: create-admin.mts --email a@b.com --name "Full Name" [--role super_admin|admin|support]  |  --list  |  --disable <email>');
  process.exit(1);
}
const [exists] = await sql`SELECT 1 FROM admin_users WHERE email = ${email}`;
if (exists) {
  console.error(`An admin with email ${email} already exists.`);
  process.exit(1);
}

// 20 random chars from an unambiguous alphabet (≈ 100 bits).
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
const temp = Array.from(randomBytes(20), (b) => ALPHABET[b % ALPHABET.length]).join("");

const ctx = await auth.$context;
const user = await ctx.internalAdapter.createUser({ email, name, emailVerified: true }, { method: "admin" });
await ctx.internalAdapter.linkAccount({ userId: user.id, providerId: "credential", accountId: user.id, password: await ctx.password.hash(temp) });
await sql.transaction([
  sql`UPDATE admin_users SET role = ${role}, status = 'active', "mustChangePassword" = true WHERE id = ${user.id}`,
  sql`INSERT INTO audit_log (actor_id, actor_type, action, entity, entity_id, after)
      VALUES ('script:create-admin', 'system', 'admin.create', 'admin_user', ${user.id}, ${JSON.stringify({ email, role })}::jsonb)`,
]);

console.log(`Created ${role} ${email}.`);
console.log(`Temporary password (shown once, share it privately): ${temp}`);
console.log("On first sign-in they must set a new password and turn on two-step verification.");
process.exit(0);
