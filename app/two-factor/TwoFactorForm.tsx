"use client";

import { Busy } from "@/components/Busy";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { inputCls, primaryBtn } from "@/components/auth-styles";

/** Second step of sign-in: 6-digit authenticator code, or a backup code. */
export function TwoFactorForm() {
  const [mode, setMode] = useState<"totp" | "backup">("totp");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const res =
      mode === "totp"
        ? await authClient.twoFactor.verifyTotp({ code: code.replace(/\s/g, ""), trustDevice: false })
        : await authClient.twoFactor.verifyBackupCode({ code: code.trim(), trustDevice: false });
    if (res.error) {
      setBusy(false);
      setError(
        res.error.status === 429
          ? "Too many attempts. Wait a few minutes."
          : res.error.status === 401
            ? "Your sign-in expired. Start again."
            : "That code didn’t work. Check your authenticator and try again.",
      );
      return;
    }
    window.location.href = "/dashboard";
  };

  return (
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-muted">{mode === "totp" ? "Enter the 6-digit code from your authenticator app." : "Enter one of your backup codes."}</p>
        <input
          value={code}
          onChange={(e) => setCode(mode === "totp" ? e.target.value.replace(/\D/g, "").slice(0, 6) : e.target.value.slice(0, 32))}
          inputMode={mode === "totp" ? "numeric" : "text"}
          autoComplete="one-time-code"
          autoFocus
          aria-label={mode === "totp" ? "Authenticator code" : "Backup code"}
          placeholder={mode === "totp" ? "123456" : "xxxxx-xxxxx"}
          className={`${inputCls} tabular text-center text-lg tracking-[0.3em]`}
        />
        {error ? <p role="alert" className="rounded-xl bg-rose-500/15 px-3 py-2 text-sm text-rose-200">{error}</p> : null}
        <button type="submit" disabled={busy || (mode === "totp" ? code.length !== 6 : code.length < 6)} className={primaryBtn}>
          {busy ? <Busy>Checking…</Busy> : "Verify"}
        </button>
        <div className="flex justify-between text-sm">
          <button type="button" onClick={() => { setMode(mode === "totp" ? "backup" : "totp"); setCode(""); setError(null); }} className="text-brand-secondary hover:underline">
            {mode === "totp" ? "Use a backup code" : "Use authenticator code"}
          </button>
          <a href="/sign-in" className="text-muted hover:text-white">Start over</a>
        </div>
      </form>
  );
}
