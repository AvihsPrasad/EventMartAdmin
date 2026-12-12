"use client";

import { Busy } from "@/components/Busy";
import { useState } from "react";
import QRCode from "qrcode";
import { authClient } from "@/lib/auth-client";
import { inputCls, primaryBtn } from "@/components/auth-styles";
import { recordTwoFactorEnabled } from "../actions";

type Step = { name: "password" } | { name: "scan"; qr: string; secret: string; backupCodes: string[] };

/** 1) confirm password → 2) scan QR + save backup codes → 3) enter first code (this is what turns 2FA on). */
export function TwoFactorSetup() {
  const [step, setStep] = useState<Step>({ name: "password" });
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const start = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const { data, error } = await authClient.twoFactor.enable({ password });
    setBusy(false);
    setPassword("");
    if (error || !data || !("totpURI" in data)) {
      return setError(error?.status === 429 ? "Too many attempts. Wait a few minutes." : "Password is incorrect.");
    }
    const secret = new URL(data.totpURI).searchParams.get("secret") ?? "";
    const qr = await QRCode.toDataURL(data.totpURI, { margin: 1, width: 220 });
    setStep({ name: "scan", qr, secret, backupCodes: data.backupCodes });
  };

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const { error } = await authClient.twoFactor.verifyTotp({ code });
    if (error) {
      setBusy(false);
      return setError(error.status === 429 ? "Too many attempts. Wait a few minutes." : "That code didn’t work. Codes change every 30 seconds; try the current one.");
    }
    await recordTwoFactorEnabled();
    window.location.href = "/dashboard";
  };

  if (step.name === "password") {
    return (
      <form onSubmit={start} className="space-y-4">
        <label className="block text-sm text-muted">
          Confirm your password
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" autoFocus className={`mt-1.5 ${inputCls}`} />
        </label>
        {error ? <p role="alert" className="rounded-xl bg-rose-500/15 px-3 py-2 text-sm text-rose-200">{error}</p> : null}
        <button type="submit" disabled={busy || !password} className={primaryBtn}>
          {busy ? <Busy>Checking…</Busy> : "Continue"}
        </button>
      </form>
    );
  }

  const download = () => {
    const blob = new Blob([`EventMart Admin backup codes\nEach code works once.\n\n${step.backupCodes.join("\n")}\n`], { type: "text/plain" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "eventmart-admin-backup-codes.txt";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <form onSubmit={verify} className="space-y-5">
      <div>
        <p className="text-sm font-medium text-white">1. Scan this code with your authenticator app</p>
        <div className="mt-3 flex justify-center rounded-xl bg-white p-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- data URL generated locally */}
          <img src={step.qr} alt="QR code for your authenticator app" width={220} height={220} />
        </div>
        <details className="mt-2 text-xs text-muted">
          <summary className="cursor-pointer">Can’t scan? Enter the key manually</summary>
          <code className="tabular mt-1 block break-all rounded-lg bg-card-2 px-2 py-1.5 text-white">{step.secret}</code>
        </details>
      </div>

      <div>
        <p className="text-sm font-medium text-white">2. Save your backup codes</p>
        <p className="mt-1 text-xs text-muted">Each works once if you lose your phone. They won’t be shown again.</p>
        <ul className="tabular mt-2 grid grid-cols-2 gap-1.5 rounded-xl bg-card-2 p-3 text-sm text-white">
          {step.backupCodes.map((c) => <li key={c}>{c}</li>)}
        </ul>
        <button type="button" onClick={download} className="mt-2 text-sm text-brand-secondary hover:underline">Download as a text file</button>
        <label className="mt-2 flex items-center gap-2 text-sm text-muted">
          <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} /> I’ve saved my backup codes somewhere safe
        </label>
      </div>

      <label className="block text-sm font-medium text-white">
        3. Enter the 6-digit code from the app
        <input
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder="123456"
          className={`mt-1.5 ${inputCls} tabular text-center text-lg tracking-[0.3em]`}
        />
      </label>
      {error ? <p role="alert" className="rounded-xl bg-rose-500/15 px-3 py-2 text-sm text-rose-200">{error}</p> : null}
      <button type="submit" disabled={busy || !saved || code.length !== 6} className={primaryBtn}>
        {busy ? <Busy>Verifying…</Busy> : "Turn on and continue"}
      </button>
    </form>
  );
}
