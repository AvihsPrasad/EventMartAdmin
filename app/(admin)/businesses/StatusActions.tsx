"use client";

import { Busy } from "@/components/Busy";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setBusinessStatus } from "./actions";
import { useToast } from "@/components/toast/Toaster";

type Move = { to: "alive" | "suspended" | "inactive"; label: string; reason: boolean; danger?: boolean };

const MOVES: Record<string, Move[]> = {
  pending: [{ to: "alive", label: "Approve", reason: false }, { to: "inactive", label: "Reject", reason: true, danger: true }],
  alive: [{ to: "suspended", label: "Suspend", reason: true, danger: true }],
  suspended: [{ to: "alive", label: "Reactivate", reason: false }],
  inactive: [{ to: "alive", label: "Reactivate", reason: false }],
};

export function StatusActions({ id, name, status }: { id: number; name: string; status: string }) {
  const router = useRouter();
  const toast = useToast();
  const [asking, setAsking] = useState<Move | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const busy = saving || refreshing;
  const [clicked, setClicked] = useState<string | null>(null);

  const run = async (m: Move) => {
    if (m.reason && !asking) return setAsking(m);
    if (!m.reason && !confirm(`${m.label} “${name}”?${m.to === "alive" ? " It becomes visible and bookable in the app." : ""}`)) return;
    setSaving(true);
    setError(null);
    const res = await setBusinessStatus({ id, from: status, to: m.to, reason: m.reason ? reason : undefined });
    setSaving(false);
    if (!res.ok) return setError(res.error);
    const done: Record<string, ["success" | "warning" | "error", string, string]> = {
      alive: ["success", status === "pending" ? `${name} approved` : `${name} is live again`, "It’s visible and bookable in the app. The owner was notified."],
      inactive: ["error", `${name} rejected`, "The owner sees your reason in their portal."],
      suspended: ["warning", `${name} suspended`, "Customers can’t book it. The owner and customers with upcoming bookings were notified."],
    };
    const [tone, title, body] = done[m.to];
    toast({ tone, title, body, action: { label: "View business", href: `/businesses?status=${m.to}&q=${id}` } });
    // Keep the spinner until the refreshed list has rendered.
    startRefresh(() => {
      setAsking(null);
      setReason("");
      router.refresh();
    });
  };

  const btn = (danger?: boolean) =>
    `rounded-full px-3.5 py-1.5 text-xs font-medium disabled:opacity-50 ${danger ? "bg-rose-500/15 text-rose-200 ring-1 ring-rose-400/30 hover:bg-rose-500/25" : "bg-pill text-ink hover:bg-white"}`;

  if (asking) {
    return (
      <div className="w-64 space-y-2">
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value.slice(0, 500))}
          rows={2}
          autoFocus
          aria-label={`Reason to ${asking.label.toLowerCase()} ${name}`}
          placeholder={`Reason to ${asking.label.toLowerCase()} (shared with the owner)`}
          className="w-full rounded-xl border border-line bg-card-2 px-3 py-2 text-xs text-white placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-viz-line/50"
        />
        {error ? <p role="alert" className="text-xs text-rose-300">{error}</p> : null}
        <div className="flex gap-2">
          <button type="button" disabled={busy} onClick={() => run(asking)} className={btn(true)}>{busy ? <Busy>Saving…</Busy> : asking.label}</button>
          <button type="button" onClick={() => { setAsking(null); setError(null); }} className="text-xs text-muted hover:text-white">Cancel</button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap justify-end gap-2">
      {(MOVES[status] ?? []).map((m) => (
        <button key={m.to} type="button" disabled={busy} onClick={() => { setClicked(m.to); run(m); }} className={btn(m.danger)}>
          {busy && clicked === m.to ? <Busy>{m.label}</Busy> : m.label}
        </button>
      ))}
      {error ? <p role="alert" className="w-full text-right text-xs text-rose-300">{error}</p> : null}
    </div>
  );
}
