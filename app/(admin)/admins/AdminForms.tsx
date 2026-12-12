"use client";

import { Busy } from "@/components/Busy";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { adminAction, createAdmin, type Result } from "./actions";
import { useToast } from "@/components/toast/Toaster";

const input = "w-full rounded-xl border border-line bg-card-2 px-3 py-2 text-sm text-white placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-viz-line/50";
const pill = "rounded-full bg-pill px-4 py-2 text-sm font-medium text-ink hover:bg-white disabled:opacity-50";
const ghost = "rounded-full px-3 py-1.5 text-xs ring-1 ring-line hover:bg-white/[0.05] disabled:opacity-50";

function TempPassword({ value, onDone }: { value: string; onDone: () => void }) {
  return (
    <div className="space-y-2 rounded-xl bg-emerald-400/10 p-3 text-left ring-1 ring-emerald-300/25">
      <p className="text-sm text-emerald-100">Temporary password. Shown once; send it privately (not by the same channel as the email).</p>
      <code className="tabular block select-all break-all rounded-lg bg-card-2 px-2 py-1.5 text-white">{value}</code>
      <div className="flex gap-3">
        <button type="button" onClick={() => navigator.clipboard.writeText(value)} className={ghost}>Copy</button>
        <button type="button" onClick={onDone} className={ghost}>Done</button>
      </div>
    </div>
  );
}

export function CreateAdmin() {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ name: "", email: "", role: "admin", myPassword: "" });
  const [res, setRes] = useState<Result | null>(null);
  const [saving, setBusy] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const busy = saving || refreshing;
  const close = () => { setOpen(false); setRes(null); setF({ name: "", email: "", role: "admin", myPassword: "" }); };

  if (!open) return <button type="button" onClick={() => setOpen(true)} className={pill}>Add admin</button>;
  return (
    <div className="card w-full max-w-md space-y-3 p-5">
      {res?.ok && res.tempPassword ? (
        <TempPassword value={res.tempPassword} onDone={close} />
      ) : (
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            const r = await createAdmin(f);
            setBusy(false);
            setF((x) => ({ ...x, myPassword: "" }));
            setRes(r);
            if (r.ok) {
              toast({ tone: "success", title: `${f.name || "Admin"} added`, body: "Share the temporary password privately. They set their own password and 2-step at first sign-in." });
              startRefresh(() => router.refresh());
            }
          }}
        >
          <p className="font-medium text-white">Add an admin</p>
          <input className={input} placeholder="Full name" aria-label="Full name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required />
          <input className={input} type="email" placeholder="Work email" aria-label="Work email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required />
          <select className={input} aria-label="Role" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>
            <option value="support">Support: view only</option>
            <option value="admin">Admin: view and approve</option>
            <option value="super_admin">Super admin: also manages admins</option>
          </select>
          <input className={input} type="password" autoComplete="current-password" placeholder="Your password (to confirm)" aria-label="Your password" value={f.myPassword} onChange={(e) => setF({ ...f, myPassword: e.target.value })} required />
          {res && !res.ok ? <p role="alert" className="text-sm text-rose-300">{res.error}</p> : null}
          <div className="flex gap-3">
            <button type="submit" disabled={busy} className={pill}>{busy ? <Busy>Creating…</Busy> : "Create"}</button>
            <button type="button" onClick={close} className="text-sm text-muted hover:text-white">Cancel</button>
          </div>
        </form>
      )}
    </div>
  );
}

type Op = "disable" | "enable" | "reset_password" | "reset_2fa" | "set_role";
const LABEL: Record<Op, string> = { disable: "Disable", enable: "Enable", reset_password: "Reset password", reset_2fa: "Reset 2-step", set_role: "Change role" };
const HINT: Record<Op, string> = {
  disable: "They are signed out and can’t sign in.",
  enable: "They can sign in again.",
  reset_password: "Gives a new temporary password and signs them out.",
  reset_2fa: "Only after confirming who they are (e.g. on a call). They set up a new authenticator on next sign-in.",
  set_role: "Takes effect on their next page load.",
};

export function AdminRowActions({ id, name, role, status }: { id: string; name: string; role: string; status: string }) {
  const router = useRouter();
  const toast = useToast();
  const [op, setOp] = useState<Op | null>(null);
  const [newRole, setNewRole] = useState(role);
  const [myPassword, setMyPassword] = useState("");
  const [res, setRes] = useState<Result | null>(null);
  const [saving, setBusy] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const busy = saving || refreshing;
  const reset = () => { setOp(null); setRes(null); setMyPassword(""); };

  if (res?.ok && res.tempPassword) return <div className="ml-auto w-72"><TempPassword value={res.tempPassword} onDone={reset} /></div>;
  if (!op) {
    const ops: Op[] = status === "active" ? ["set_role", "reset_password", "reset_2fa", "disable"] : ["enable"];
    return (
      <div className="flex flex-wrap justify-end gap-1.5">
        {ops.map((o) => <button key={o} type="button" onClick={() => setOp(o)} className={`${ghost} ${o === "disable" ? "text-rose-200" : ""}`}>{LABEL[o]}</button>)}
      </div>
    );
  }
  return (
    <form
      className="ml-auto w-72 space-y-2 text-left"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const r = await adminAction({ id, op, myPassword, ...(op === "set_role" ? { role: newRole } : {}) });
        setBusy(false);
        setMyPassword("");
        setRes(r);
        if (r.ok) {
          const msg: Record<Op, [ "success" | "warning" | "info", string ]> = {
            disable: ["warning", `${name} disabled and signed out`],
            enable: ["success", `${name} can sign in again`],
            reset_password: ["warning", `${name}’s password was reset`],
            reset_2fa: ["warning", `${name}’s 2-step verification was reset`],
            set_role: ["info", `${name} is now ${newRole.replace("_", " ")}`],
          };
          toast({ tone: msg[op][0], title: msg[op][1] });
          startRefresh(() => {
            router.refresh();
            if (!r.tempPassword) reset();
          });
        }
      }}
    >
      <p className="text-sm text-white">{LABEL[op]}: {name}</p>
      <p className="text-xs text-muted">{HINT[op]}</p>
      {op === "set_role" ? (
        <select className={input} aria-label="New role" value={newRole} onChange={(e) => setNewRole(e.target.value)}>
          <option value="support">Support</option>
          <option value="admin">Admin</option>
          <option value="super_admin">Super admin</option>
        </select>
      ) : null}
      <input className={input} type="password" autoComplete="current-password" autoFocus placeholder="Your password" aria-label="Your password" value={myPassword} onChange={(e) => setMyPassword(e.target.value)} required />
      {res && !res.ok ? <p role="alert" className="text-xs text-rose-300">{res.error}</p> : null}
      <div className="flex gap-3">
        <button type="submit" disabled={busy} className={ghost}>{busy ? <Busy>Working…</Busy> : "Confirm"}</button>
        <button type="button" onClick={reset} className="text-xs text-muted hover:text-white">Cancel</button>
      </div>
    </form>
  );
}
