import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "@/lib/auth";

export type AdminRole = "super_admin" | "admin" | "support";
export type Admin = { id: string; name: string; email: string; role: AdminRole; twoFactorEnabled: boolean; mustChangePassword: boolean };

const RANK: Record<AdminRole, number> = { support: 1, admin: 2, super_admin: 3 };

/** Raw session lookup (validated against admin_sessions). Null when signed out or disabled. */
export const getAdmin = cache(async (): Promise<Admin | null> => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;
  const u = session.user as typeof session.user & { role?: string; status?: string; mustChangePassword?: boolean; twoFactorEnabled?: boolean | null };
  if (u.status !== "active") return null;
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: (u.role ?? "support") as AdminRole,
    twoFactorEnabled: !!u.twoFactorEnabled,
    mustChangePassword: !!u.mustChangePassword,
  };
});

/**
 * The single gate for admin pages and actions (docs/SECURITY.md).
 * - signed in with an active admin account
 * - first-login setup finished: new password set, 2FA enabled (unless `setup: true`, used by those setup pages)
 * - role at least `role` (support < admin < super_admin)
 */
export const requireAdmin = cache(async (opts?: { role?: AdminRole; setup?: boolean }): Promise<Admin & { actorId: string }> => {
  const admin = await getAdmin();
  if (!admin) redirect("/sign-in");
  if (!opts?.setup) {
    if (admin.mustChangePassword) redirect("/account/password");
    if (!admin.twoFactorEnabled) redirect("/account/two-factor");
  }
  if (opts?.role && RANK[admin.role] < RANK[opts.role]) redirect("/dashboard?denied=1");
  return { ...admin, actorId: admin.id };
});

export const canWrite = (role: AdminRole) => RANK[role] >= RANK.admin;
