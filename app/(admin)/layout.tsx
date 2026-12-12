import { AdminRail } from "@/components/AdminRail";
import { AdminTopBar } from "@/components/AdminTopBar";
import { ToastProvider } from "@/components/toast/Toaster";
import { requireAdmin } from "@/lib/server/admin";
import { sql } from "@/lib/server/db";
import { checkOverdueReviews } from "@/lib/server/inbox";
import { cookies } from "next/headers";
import { parseTheme, THEME_COOKIE } from "@/lib/theme";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: LayoutProps<"/">) {
  const admin = await requireAdmin();
  await checkOverdueReviews();
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  const [c] = (await sql`
    SELECT (SELECT count(*) FROM vendors WHERE status = 'pending')::int AS pending,
           (SELECT count(*) FROM support_requests WHERE status = 'open')::int AS support`) as { pending: number; support: number }[];
  return (
    <ToastProvider>
    <div className="min-h-screen lg:flex">
      <AdminRail role={admin.role} badges={{ "/businesses": { n: c.pending, tip: "to review" }, "/support": { n: c.support, tip: "open" } }} />
      <div className="flex min-w-0 flex-1 flex-col">
        <AdminTopBar name={admin.name} email={admin.email} role={admin.role} theme={theme} />
        <main className="mx-auto w-full max-w-[1600px] flex-1 px-4 pb-28 pt-6 sm:px-8 lg:pb-10">{children}</main>
      </div>
    </div>
    </ToastProvider>
  );
}
