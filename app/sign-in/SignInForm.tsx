"use client";

import { Busy } from "@/components/Busy";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { inputCls, primaryBtn } from "@/components/auth-styles";

export function SignInForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const { data, error } = await authClient.signIn.email({ email: email.trim(), password });
    if (error) {
      setBusy(false);
      // Same message for unknown email and wrong password (no account enumeration).
      setError(error.status === 429 ? "Too many attempts. Wait a few minutes and try again." : "Email or password is incorrect.");
      return;
    }
    // 2FA-enabled accounts are redirected to /two-factor by the client plugin.
    if (data && !("twoFactorRedirect" in data && data.twoFactorRedirect)) {
      const next = new URLSearchParams(window.location.search).get("next");
      window.location.href = next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="block text-sm text-muted">
        Email
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" autoFocus className={`mt-1.5 ${inputCls}`} />
      </label>
      <label className="block text-sm text-muted">
        Password
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" className={`mt-1.5 ${inputCls}`} />
      </label>
      {error ? <p role="alert" className="rounded-xl bg-rose-500/15 px-3 py-2 text-sm text-rose-200">{error}</p> : null}
      <button type="submit" disabled={busy} className={primaryBtn}>
        {busy ? <Busy>Signing in…</Busy> : "Sign in"}
      </button>
    </form>
  );
}
