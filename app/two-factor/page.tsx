import { AuthCard } from "@/components/AuthCard";
import { TwoFactorForm } from "./TwoFactorForm";

export const metadata = { title: "Two-step verification" };

export default function TwoFactorPage() {
  return (
    <AuthCard title="Two-step verification">
      <TwoFactorForm />
    </AuthCard>
  );
}
