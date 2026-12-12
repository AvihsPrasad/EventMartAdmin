"use client";

import { useEffect, useRef, useState } from "react";
import Form from "next/form";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, KeyRound, LogOut, Search } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { Monogram } from "./Brand";
import { FormPending } from "./Busy";
import { NotificationBell, type BellItem } from "./NotificationBell";
import { useToast } from "./toast/Toaster";
import { toastFor } from "@/lib/notification-tones";
import { ThemeToggle } from "./ThemeToggle";
import type { ThemePref } from "@/lib/theme";

const TITLES: [string, string][] = [
  ["/dashboard", "Overview"],
  ["/businesses", "Businesses"],
  ["/bookings", "Bookings"],
  ["/customers", "Customers"],
  ["/support", "Support"],
  ["/audit", "Audit log"],
  ["/admins", "Admins"],
  ["/search", "Search"],
];

const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "A";

/** Page title (the page's h1), global search, profile menu and the notification bell. */
export function AdminTopBar({ name, email, role, theme }: { name: string; email: string; role: string; theme: ThemePref }) {
  const path = usePathname();
  const title = TITLES.find(([p]) => path === p || path.startsWith(`${p}/`))?.[1] ?? "Admin";
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const toast = useToast();
  // New notifications while the console is open pop up as toasts (max 3 at once, then a summary).
  const onNew = (items: BellItem[]) => {
    for (const n of items.slice(-3)) {
      const t = toastFor(n.kind);
      toast({ tone: t.tone, title: n.title, body: n.body, action: { label: t.action, href: `/notifications/${n.id}` } });
    }
    if (items.length > 3) toast({ tone: "info", title: `${items.length - 3} more notification${items.length - 3 === 1 ? "" : "s"}`, body: "Open the bell to see them all." });
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !menu.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const signOut = async () => {
    setSigningOut(true);
    await authClient.signOut();
    window.location.href = "/sign-in";
  };

  return (
    <header className="flex flex-wrap items-center gap-3 px-4 pt-5 sm:px-8 lg:pt-8">
      <div className="lg:hidden"><Monogram size={38} /></div>
      <h1 className="mr-auto text-[28px] font-normal tracking-tight text-white sm:text-[34px]">{title}</h1>

      <Form action="/search" role="search" className="relative order-last w-full sm:order-none sm:w-[300px]">
        <Search size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
        <input
          name="q"
          maxLength={80}
          placeholder="Search"
          aria-label="Search businesses, bookings and customers"
          className="h-12 w-full rounded-full border border-line bg-white/[0.03] pl-11 pr-10 text-sm text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/50"
        />
        <FormPending className="absolute right-4 top-1/2 -translate-y-1/2 text-muted" />
      </Form>

      <div ref={menu} className="relative">
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-haspopup="menu"
          className="flex h-12 items-center gap-3 rounded-full border border-line bg-white/[0.03] py-1 pl-1 pr-4 text-left shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] hover:bg-white/[0.06]"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-accent to-brand text-sm font-semibold text-snow" aria-hidden>
            {initials(name)}
          </span>
          <span className="hidden leading-tight sm:block">
            <span className="block max-w-[160px] truncate text-sm text-white">{name}</span>
            <span className="block max-w-[160px] truncate text-xs text-muted">{email}</span>
          </span>
          <ChevronDown size={16} className={`text-muted transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
        </button>
        {open ? (
          <div role="menu" className="absolute right-0 top-full z-50 mt-2 w-56 overflow-hidden rounded-2xl border border-line bg-card p-1.5 shadow-2xl shadow-black/60">
            <p className="px-3 pb-2 pt-1.5 text-xs capitalize text-muted">{role.replace("_", " ")}</p>
            <Link role="menuitem" href="/account/password" onClick={() => setOpen(false)} className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-fg hover:bg-white/[0.06]">
              <KeyRound size={15} aria-hidden /> Change password
            </Link>
            <button role="menuitem" type="button" onClick={signOut} disabled={signingOut} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-fg hover:bg-white/[0.06] disabled:opacity-60">
              <LogOut size={15} aria-hidden /> {signingOut ? "Signing out…" : "Sign out"}
            </button>
          </div>
        ) : null}
      </div>

      <ThemeToggle initial={theme} className="icon-btn h-12 w-12 text-fg" />
      <NotificationBell onNew={onNew} pollMs={30_000} buttonClassName="icon-btn h-12! w-12! bg-transparent!" />
    </header>
  );
}
