// Better Auth config for the admin app (own login: no Clerk, no customer or vendor accounts).
// No "server-only" import here so scripts/ (tsx) can reuse it; app code imports it only from server modules.
import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { twoFactor } from "better-auth/plugins";
import { createAuthMiddleware, isAPIError } from "better-auth/api";
import { neon } from "@neondatabase/serverless";
import { notifyAdmin, notifyAdmins } from "./notify.ts";
import { Pool } from "pg";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
if (!process.env.BETTER_AUTH_SECRET || process.env.BETTER_AUTH_SECRET.length < 32) {
  throw new Error("BETTER_AUTH_SECRET must be set (32+ chars)");
}

const prod = process.env.NODE_ENV === "production";

export const auth = betterAuth({
  appName: "EventMart Admin",
  baseURL: process.env.BETTER_AUTH_URL ?? "http://localhost:3001",
  secret: process.env.BETTER_AUTH_SECRET,
  database: new Pool({ connectionString: process.env.DATABASE_URL, max: 5 }),

  // Own tables (admin_*), separate from customers (users) and vendors (vendor_users).
  user: {
    modelName: "admin_users",
    additionalFields: {
      role: { type: "string", required: true, defaultValue: "admin", input: false }, // super_admin | admin | support
      status: { type: "string", required: true, defaultValue: "active", input: false }, // active | disabled
      mustChangePassword: { type: "boolean", required: true, defaultValue: true, input: false },
    },
  },
  session: {
    modelName: "admin_sessions",
    expiresIn: 60 * 60 * 8, // 8 h absolute
    updateAge: 60 * 30, // refresh every 30 min of activity
    freshAge: 60 * 10, // sensitive actions need a sign-in within 10 min
  },
  account: { modelName: "admin_accounts" },
  verification: { modelName: "admin_verifications" },

  emailAndPassword: {
    enabled: true,
    disableSignUp: true, // admins are created by a super admin or the bootstrap script only
    minPasswordLength: 14,
    maxPasswordLength: 128,
    revokeSessionsOnPasswordReset: true,
  },

  rateLimit: {
    enabled: true,
    storage: "database",
    modelName: "admin_rate_limits",
    window: 60,
    max: 60,
    customRules: {
      "/sign-in/email": { window: 300, max: 5 },
      "/two-factor/verify-totp": { window: 300, max: 5 },
      "/two-factor/verify-backup-code": { window: 300, max: 5 },
      "/change-password": { window: 300, max: 5 },
    },
  },

  advanced: {
    cookiePrefix: "em_admin",
    useSecureCookies: prod,
    ipAddress: { ipAddressHeaders: ["x-forwarded-for", "x-real-ip"] },
  },

  hooks: {
    // A6: record failed sign-ins on real admin accounts; 5 within 15 minutes alerts the super admins and the owner.
    after: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== "/sign-in/email" || !isAPIError(ctx.context.returned)) return;
      const email = typeof ctx.body?.email === "string" ? ctx.body.email.trim().toLowerCase() : "";
      if (!email) return;
      try {
        const sql = neon(process.env.DATABASE_URL!);
        const [u] = (await sql`SELECT id, name FROM admin_users WHERE email = ${email}`) as { id: string; name: string }[];
        if (!u) return; // unknown email: nothing to protect, and no account enumeration via the log
        const [{ n }] = (await sql`
          WITH ins AS (
            INSERT INTO audit_log (actor_id, actor_type, action, entity, entity_id)
            VALUES ('auth:sign-in', 'system', 'admin.signin_failed', 'admin_user', ${u.id}) RETURNING 1
          )
          SELECT (SELECT count(*)::int FROM audit_log WHERE action = 'admin.signin_failed' AND entity_id = ${u.id}
                    AND created_at > now() - interval '15 minutes') + 1 AS n`) as { n: number }[];
        if (n >= 5) {
          const hour = new Date().toISOString().slice(0, 13);
          const note = { kind: "admin.signin_failed", link: "/audit?q=admin.signin_failed", key: `signin-failed-${u.id}-${hour}` };
          await notifyAdmins({ ...note, title: `${n} failed sign-ins for ${u.name}`, body: "Within 15 minutes. If this wasn’t them, consider resetting their password." }, ["super_admin"]);
          await notifyAdmin(u.id, { ...note, title: "Failed sign-in attempts on your account", body: `${n} wrong passwords in 15 minutes. If this wasn’t you, change your password.`, link: "/account/password" });
        }
      } catch (e) {
        console.error("Failed sign-in tracking:", e instanceof Error ? e.message : e);
      }
    }),
  },

  plugins: [
    twoFactor({ issuer: "EventMart Admin", twoFactorTable: "admin_two_factors" }),
    nextCookies(), // must be last: lets server actions set auth cookies
  ],
});

export type AdminSession = typeof auth.$Infer.Session;
