"use client";

// Twin of ../EventMartVendor/components/NotificationBell.tsx: keep both in step.
// `onNew` (toasts for notifications that arrive while the portal is open) and `pollMs`.
import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, CheckCheck, LoaderCircle } from "lucide-react";

export type BellItem = { id: string; kind: string; title: string; body: string | null; read: boolean; at: string; context?: string | null };
type Item = BellItem;
type Inbox = { unread: number; items: Item[] };

const POLL_MS = 60_000;
const SEEN_KEY = "em_notif_seen"; // highest notification id already surfaced in this browser tab session

function ago(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)} d ago`;
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

/**
 * Bell with unread badge and a dropdown of the latest notifications.
 * Fetches on mount, every minute, when the tab regains focus and when opened.
 */
export function NotificationBell({
  align = "right",
  buttonClassName = "",
  onNew,
  pollMs = POLL_MS,
}: {
  align?: "left" | "right" | "sidebar";
  buttonClassName?: string;
  /** Called with notifications that arrived since the last check (oldest first). Not called on the first load. */
  onNew?: (items: BellItem[]) => void;
  pollMs?: number;
}) {
  const [data, setData] = useState<Inbox | null>(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [opening, setOpening] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  // Bumped on every local change, so a fetch that started earlier can't overwrite newer state.
  const version = useRef(0);
  const seen = useRef<number | null>(null);
  const onNewRef = useRef(onNew);
  useEffect(() => {
    onNewRef.current = onNew;
  }, [onNew]);

  const load = useCallback(async () => {
    const v = version.current;
    try {
      const r = await fetch("/api/notifications", { cache: "no-store" });
      if (r.ok) {
        const next = (await r.json()) as Inbox;
        if (v === version.current) setData(next);
        // Surface notifications we haven't shown yet in this tab session (none on the very first load).
        const maxId = next.items.reduce((m, i) => Math.max(m, Number(i.id)), 0);
        if (seen.current === null) seen.current = Number(sessionStorage.getItem(SEEN_KEY)) || maxId;
        const fresh = next.items.filter((i) => Number(i.id) > (seen.current ?? 0) && !i.read).reverse();
        if (fresh.length) onNewRef.current?.(fresh);
        seen.current = Math.max(seen.current, maxId);
        sessionStorage.setItem(SEEN_KEY, String(seen.current));
      }
    } catch {
      /* offline: keep what we have */
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const t = setInterval(load, pollMs);
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    return () => {
      clearTimeout(first);
      clearInterval(t);
      window.removeEventListener("focus", onFocus);
    };
  }, [load, pollMs]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const toggle = async () => {
    const next = !open;
    setOpen(next);
    if (next) {
      setLoading(true);
      await load();
      setLoading(false);
    }
  };

  const readAll = async () => {
    version.current++;
    setData((d) => (d ? { unread: 0, items: d.items.map((i) => ({ ...i, read: true })) } : d));
    await fetch("/api/notifications", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "read_all" }) });
    await load();
  };

  const unread = data?.unread ?? 0;

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        className={`relative flex h-11 w-11 items-center justify-center rounded-full border border-line bg-white/[0.04] text-fg hover:bg-white/10 ${buttonClassName}`}
      >
        <Bell size={19} aria-hidden />
        {unread ? (
          <span className="tabular absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-viz-line px-1 text-[11px] font-semibold text-snow ring-2 ring-ink">
            {unread > 99 ? "99+" : unread}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Notifications"
          className={`absolute top-full z-50 mt-2 w-[min(24rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-line bg-card shadow-2xl shadow-black/50 ${align === "right" ? "right-0" : align === "left" ? "left-0" : "right-0 md:left-0 md:right-auto"}`}
        >
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="font-medium text-white">Notifications</p>
            {unread ? (
              <button type="button" onClick={readAll} className="flex items-center gap-1.5 text-xs text-brand-secondary hover:underline">
                <CheckCheck size={14} aria-hidden /> Mark all as read
              </button>
            ) : null}
          </div>
          <div className="max-h-[70vh] overflow-y-auto">
            {!data && loading ? (
              <div className="flex justify-center py-10 text-muted"><LoaderCircle size={20} className="animate-spin" aria-label="Loading" /></div>
            ) : !data?.items.length ? (
              <p className="px-4 py-10 text-center text-sm text-muted">You’re all caught up.</p>
            ) : (
              <ul>
                {data.items.map((n) => (
                  <li key={n.id}>
                    <a
                      href={`/notifications/${n.id}`}
                      onClick={() => setOpening(n.id)}
                      className={`flex gap-3 border-b border-line px-4 py-3 last:border-0 hover:bg-white/[0.04] ${n.read ? "" : "bg-white/[0.025]"}`}
                    >
                      <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read ? "bg-transparent" : "bg-viz-line"}`} aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className={`block text-sm ${n.read ? "text-fg" : "font-medium text-white"}`}>{n.title}</span>
                        {n.body ? <span className="mt-0.5 line-clamp-2 block text-xs text-muted">{n.body}</span> : null}
                        <span className="mt-1 block text-[11px] text-muted">
                          {ago(n.at)}
                          {n.context ? ` · ${n.context}` : ""}
                          {n.read ? "" : <span className="sr-only"> · unread</span>}
                        </span>
                      </span>
                      {opening === n.id ? <LoaderCircle size={15} className="mt-1 shrink-0 animate-spin text-muted" aria-label="Opening" /> : null}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
