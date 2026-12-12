"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ClipboardList, LayoutGrid, LifeBuoy, LogOut, ReceiptText, ShieldCheck, Store, Users, type LucideIcon } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { Monogram } from "./Brand";
import { LinkPending } from "./Busy";

type NavItem = { href: string; label: string; icon: LucideIcon; superOnly?: boolean };

export const NAV: NavItem[] = [
  { href: "/dashboard", label: "Overview", icon: LayoutGrid },
  { href: "/businesses", label: "Businesses", icon: Store },
  { href: "/bookings", label: "Bookings", icon: ReceiptText },
  { href: "/customers", label: "Customers", icon: Users },
  { href: "/support", label: "Support", icon: LifeBuoy },
  { href: "/audit", label: "Audit log", icon: ClipboardList },
  { href: "/admins", label: "Admins", icon: ShieldCheck, superOnly: true },
];

/** Tooltip shown beside a rail icon on hover / keyboard focus. */
function Tip({ children }: { children: React.ReactNode }) {
  return (
    <span className="pointer-events-none absolute left-[calc(100%+12px)] top-1/2 z-50 -translate-y-1/2 whitespace-nowrap rounded-lg bg-pill px-2.5 py-1 text-xs font-medium text-ink opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
      {children}
    </span>
  );
}

/**
 * Desktop: slim icon rail (logo, icons, sign out at the bottom); the active page is a white tile.
 * Mobile: a floating bottom bar with the same items.
 */
/** Attention counts per rail item, e.g. businesses waiting for review, open support messages. */
export type RailBadges = Partial<Record<string, { n: number; tip: string }>>;

export function AdminRail({ role, badges }: { role: string; badges: RailBadges }) {
  const path = usePathname();
  const [signingOut, setSigningOut] = useState(false);
  const items = NAV.filter((n) => !n.superOnly || role === "super_admin");
  const signOut = async () => {
    setSigningOut(true);
    await authClient.signOut();
    window.location.href = "/sign-in";
  };

  return (
    <>
      <aside
        aria-label="Sidebar"
        className="sticky top-3 m-3 mr-0 hidden h-[calc(100vh-1.5rem)] w-[68px] shrink-0 flex-col items-center rounded-[26px] border border-line bg-rail py-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] lg:flex"
      >
        <Link href="/dashboard" aria-label="EventMart admin home" className="group relative">
          <Monogram size={38} />
          <Tip>EventMart Admin</Tip>
        </Link>

        <nav aria-label="Main" className="mt-8 flex flex-1 flex-col items-center gap-1.5">
          {items.map(({ href, label, icon: Icon }) => {
            const active = path === href || path.startsWith(`${href}/`);
            const badge = badges[href]?.n ? badges[href] : undefined;
            return (
              <Link
                key={href}
                href={href}
                aria-label={badge ? `${label}, ${badge.n} ${badge.tip}` : label}
                aria-current={active ? "page" : undefined}
                className={`group relative flex h-11 w-11 items-center justify-center rounded-xl transition-colors ${
                  active ? "bg-white text-ink shadow-[0_10px_30px_-10px_rgba(255,255,255,0.45)]" : "text-muted hover:bg-white/[0.06] hover:text-white"
                }`}
              >
                <Icon size={19} strokeWidth={active ? 2.2 : 1.8} aria-hidden />
                {badge ? (
                  <span aria-hidden className="tabular absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-amber-400 px-1 text-[10px] font-semibold text-amber-950">
                    {badge.n > 99 ? "99+" : badge.n}
                  </span>
                ) : null}
                <span className="absolute -bottom-1 right-1"><LinkPending className={active ? "text-ink" : "text-muted"} /></span>
                <Tip>{label}{badge ? ` · ${badge.n} ${badge.tip}` : ""}</Tip>
              </Link>
            );
          })}
        </nav>

        <button type="button" onClick={signOut} disabled={signingOut} aria-label="Sign out" className="group relative flex h-11 w-11 items-center justify-center rounded-xl text-muted hover:bg-white/[0.06] hover:text-white disabled:opacity-60">
          <LogOut size={19} aria-hidden className={signingOut ? "animate-pulse" : ""} />
          <Tip>{signingOut ? "Signing out…" : "Sign out"}</Tip>
        </button>
      </aside>

      {/* Mobile bottom bar */}
      <nav aria-label="Main" className="fixed inset-x-3 bottom-3 z-30 flex justify-between rounded-full border border-line bg-rail/95 p-1.5 backdrop-blur lg:hidden">
        {items.map(({ href, label, icon: Icon }) => {
          const active = path === href || path.startsWith(`${href}/`);
          const badge = badges[href]?.n ? badges[href] : undefined;
          return (
            <Link
              key={href}
              href={href}
              aria-label={badge ? `${label}, ${badge.n} ${badge.tip}` : label}
              aria-current={active ? "page" : undefined}
              className={`relative flex h-11 flex-1 items-center justify-center rounded-full ${active ? "bg-white text-ink" : "text-muted"}`}
            >
              <Icon size={20} aria-hidden />
              {badge ? <span className="absolute right-[22%] top-1.5 h-2 w-2 rounded-full bg-amber-400" aria-hidden /> : null}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
