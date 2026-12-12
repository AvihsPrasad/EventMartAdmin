"use client";

import { Busy } from "@/components/Busy";
import { useState } from "react";
import { inputCls, primaryBtn } from "@/components/auth-styles";
import { changePassword } from "../actions";

export function PasswordForm({ next }: { next: string }) {
  const [form, setForm] = useState({ currentPassword: "", newPassword: "", confirm: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const res = await changePassword(form);
    if (!res.ok) {
      setBusy(false);
      return setError(res.error);
    }
    window.location.href = next;
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="block text-sm text-muted">
        Current (temporary) password
        <input type="password" value={form.currentPassword} onChange={set("currentPassword")} required autoComplete="current-password" autoFocus className={`mt-1.5 ${inputCls}`} />
      </label>
      <label className="block text-sm text-muted">
        New password
        <input type="password" value={form.newPassword} onChange={set("newPassword")} required minLength={14} maxLength={128} autoComplete="new-password" className={`mt-1.5 ${inputCls}`} />
        <span className="mt-1 block text-xs">At least 14 characters. A passphrase of several words works well.</span>
      </label>
      <label className="block text-sm text-muted">
        Confirm new password
        <input type="password" value={form.confirm} onChange={set("confirm")} required autoComplete="new-password" className={`mt-1.5 ${inputCls}`} />
      </label>
      {error ? <p role="alert" className="rounded-xl bg-rose-500/15 px-3 py-2 text-sm text-rose-200">{error}</p> : null}
      <button type="submit" disabled={busy} className={primaryBtn}>
        {busy ? <Busy>Saving…</Busy> : "Save password"}
      </button>
    </form>
  );
}
