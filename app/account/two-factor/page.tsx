import { redirect } from "next/navigation";
import { AuthCard } from "@/components/AuthCard";
import { requireAdmin } from "@/lib/server/admin";
import { TwoFactorSetup } from "./TwoFactorSetup";

export const metadata = { title: "Set up two-step verification" };

/** First-login step 2 (after the password change): two-step verification is mandatory for every admin. */
export default async function TwoFactorSetupPage() {
  const admin = await requireAdmin({ setup: true });
  if (admin.mustChangePassword) redirect("/account/password");
  if (admin.twoFactorEnabled) redirect("/dashboard");
  return (
    <AuthCard title="Set up two-step verification" subtitle="Required for every admin account. You’ll need an authenticator app such as Google Authenticator, 1Password or Authy.">
      <TwoFactorSetup />
    </AuthCard>
  );
}
