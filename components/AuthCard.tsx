import { ShieldCheck } from "lucide-react";
import { cookies } from "next/headers";
import { Monogram } from "./Brand";
import { ThemeToggle } from "./ThemeToggle";
import { parseTheme, THEME_COOKIE } from "@/lib/theme";

/** Centered card for sign-in / 2FA / first-login setup. Deliberately plain: internal tool. */
export async function AuthCard({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <main className="relative flex min-h-screen items-center justify-center px-4 py-10">
      <div className="absolute right-4 top-4"><ThemeToggle initial={theme} className="icon-btn h-11 w-11 text-fg" /></div>
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center gap-3">
          <Monogram size={42} />
          <div className="leading-tight">
            <div className="text-lg font-semibold text-white">
              Event<span className="text-brand-secondary">Mart</span>
            </div>
            <div className="flex items-center gap-1 text-xs text-amber-200">
              <ShieldCheck size={12} aria-hidden /> Admin console
            </div>
          </div>
        </div>
        <div className="card p-7">
          <h1 className="text-2xl font-semibold text-white">{title}</h1>
          {subtitle ? <p className="mt-1.5 text-sm text-muted">{subtitle}</p> : null}
          <div className="mt-6">{children}</div>
        </div>
        <p className="mt-5 text-center text-xs text-muted">Restricted to EventMart staff. All actions are logged.</p>
      </div>
    </main>
  );
}

export { inputCls, primaryBtn } from "./auth-styles";
