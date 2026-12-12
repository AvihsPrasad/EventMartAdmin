import { AuthCard } from "@/components/AuthCard";
import { requireAdmin } from "@/lib/server/admin";
import { PasswordForm } from "./PasswordForm";

export const metadata = { title: "Set your password" };

export default async function PasswordPage() {
  const admin = await requireAdmin({ setup: true });
  return (
    <AuthCard
      title={admin.mustChangePassword ? "Set your own password" : "Change password"}
      subtitle={
        admin.mustChangePassword
          ? "Your account was created with a temporary password. Replace it before continuing."
          : "Other sessions will be signed out."
      }
    >
      <PasswordForm next={admin.twoFactorEnabled ? "/dashboard" : "/account/two-factor"} />
    </AuthCard>
  );
}
