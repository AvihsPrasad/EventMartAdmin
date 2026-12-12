"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";

/**
 * Admin toasts (reference: rounded pill cards that hug their content, a soft tinted circle with a solid icon,
 * a title, an optional description and an optional coloured action link). Colours per tone are CSS variables
 * (globals.css `.toast-*`) so they work in light and dark. Every toast has an icon AND a title (never colour alone).
 *
 *   const toast = useToast();
 *   toast({ tone: "success", title: "Business approved", action: { label: "View business", href: "/businesses?..." } });
 */

export type ToastTone = "success" | "info" | "warning" | "error";
export type ToastInput = {
  tone: ToastTone;
  title: string;
  body?: string | null;
  action?: { label: string; href: string } | null;
  duration?: number;
};
type Toast = ToastInput & { id: number };

const LABEL: Record<ToastTone, string> = { success: "Success", info: "Notice", warning: "Warning", error: "Error" };
const MAX_VISIBLE = 4;
const DEFAULT_MS = 7000;

/** Solid icons like the reference: amber triangle, red diamond, green rounded square with a tick, blue "i" tile. */
function ToneIcon({ tone }: { tone: ToastTone }) {
  const common = { width: 34, height: 34, viewBox: "0 0 32 32", "aria-hidden": true } as const;
  if (tone === "warning")
    return (
      <svg {...common}>
        <path d="M13.4 4.6a3 3 0 0 1 5.2 0l10.6 18.6A3 3 0 0 1 26.6 27.7H5.4a3 3 0 0 1-2.6-4.5Z" fill="var(--t)" />
        <rect x="14.6" y="11" width="2.8" height="8.6" rx="1.4" fill="#fff" />
        <circle cx="16" cy="22.8" r="1.7" fill="#fff" />
      </svg>
    );
  if (tone === "error")
    return (
      <svg {...common}>
        <rect x="6.1" y="6.1" width="19.8" height="19.8" rx="4.5" transform="rotate(45 16 16)" fill="var(--t)" />
        <rect x="14.6" y="9.4" width="2.8" height="8.8" rx="1.4" fill="#fff" />
        <circle cx="16" cy="21.6" r="1.7" fill="#fff" />
      </svg>
    );
  if (tone === "success")
    return (
      <svg {...common}>
        <rect x="4" y="4" width="24" height="24" rx="6.5" fill="var(--t)" />
        <path d="m10 16.4 4.1 4.1 8.2-9" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  return (
    <svg {...common}>
      <rect x="6" y="4" width="20" height="24" rx="6.5" fill="var(--t)" />
      <circle cx="16" cy="10.2" r="2" fill="#fff" />
      <rect x="14.4" y="14" width="3.2" height="9.6" rx="1.6" fill="#fff" />
    </svg>
  );
}

const ToastContext = createContext<(t: ToastInput) => void>(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);
  const dismiss = useCallback((id: number) => setToasts((ts) => ts.filter((t) => t.id !== id)), []);
  const push = useCallback((t: ToastInput) => {
    const id = nextId.current++;
    setToasts((ts) => [...ts, { ...t, id }].slice(-MAX_VISIBLE));
  }, []);

  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-3 top-3 z-[70] flex flex-col items-end gap-3 sm:inset-x-auto sm:right-6 sm:top-24 sm:max-w-[560px] lg:top-28">
        {toasts.map((t) => <ToastCard key={t.id} toast={t} onClose={() => dismiss(t.id)} />)}
      </div>
    </ToastContext.Provider>
  );
}

function ToastCard({ toast, onClose }: { toast: Toast; onClose: () => void }) {
  const [shown, setShown] = useState(false);
  const [paused, setPaused] = useState(false);
  const left = useRef(toast.duration ?? DEFAULT_MS);
  const started = useRef(0);

  useEffect(() => {
    const f = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(f);
  }, []);

  // Auto-dismiss; hover / focus pauses it.
  useEffect(() => {
    if (paused) return;
    started.current = Date.now();
    const timer = setTimeout(onClose, left.current);
    return () => {
      clearTimeout(timer);
      left.current -= Date.now() - started.current;
    };
  }, [paused, onClose]);

  const a = toast.action;
  const actionCls = "mt-0.5 inline-block text-[15px] font-semibold text-[color:var(--t-text)] hover:underline";

  return (
    <div
      role={toast.tone === "error" ? "alert" : "status"}
      aria-live={toast.tone === "error" ? "assertive" : "polite"}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className={`toast-pill toast-${toast.tone} pointer-events-auto flex w-full items-center gap-4 rounded-[36px] border border-line bg-card py-2.5 pl-2.5 pr-4 transition-all duration-300 ease-out motion-reduce:transition-none sm:w-fit ${
        shown ? "translate-y-0 opacity-100" : "-translate-y-2 opacity-0"
      }`}
    >
      <span className="flex h-16 w-16 shrink-0 items-center justify-center self-start rounded-full bg-[color:var(--t-soft)]">
        <ToneIcon tone={toast.tone} />
      </span>
      <span className="min-w-0 flex-1 py-1.5">
        <span className="sr-only">{LABEL[toast.tone]}: </span>
        <span className="block text-base font-semibold leading-snug text-white">{toast.title}</span>
        {toast.body ? <span className="mt-0.5 line-clamp-3 block text-[15px] leading-snug text-muted">{toast.body}</span> : null}
        {a ? (
          a.href.startsWith("/notifications/") ? (
            // Route handler (marks read, redirects): a plain link, not client navigation.
            <a href={a.href} onClick={onClose} className={actionCls}>{a.label}</a>
          ) : (
            <Link href={a.href} onClick={onClose} className={actionCls}>{a.label}</Link>
          )
        ) : null}
      </span>
      <button type="button" onClick={onClose} aria-label="Dismiss notification" className="ml-2 flex h-10 w-10 shrink-0 items-center justify-center self-start rounded-full text-muted hover:bg-white/[0.06] hover:text-white">
        <X size={22} strokeWidth={2} aria-hidden />
      </button>
    </div>
  );
}
