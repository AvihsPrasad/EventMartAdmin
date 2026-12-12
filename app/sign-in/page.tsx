import { redirect } from "next/navigation";
import { AuthCard } from "@/components/AuthCard";
import { SignInForm } from "./SignInForm";
import { getAdmin } from "@/lib/server/admin";

export const metadata = { title: "Sign in" };

export default async function SignInPage() {
  if (await getAdmin()) redirect("/dashboard");
  return (
    <AuthCard title="Sign in" subtitle="Use your EventMart admin account. There is no self sign-up.">
      <SignInForm />
    </AuthCard>
  );
}
