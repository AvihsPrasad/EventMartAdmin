"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Busy } from "@/components/Busy";
import { useToast } from "@/components/toast/Toaster";
import { replySupport, setSupportStatus } from "./actions";

/** Reply box + resolve / reopen for one support message. */
export function SupportActions({ id, status, hasReply }: { id: number; status: "open" | "resolved"; hasReply: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [writing, setWriting] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [doing, setDoing] = useState<string | null>(null);
  const [refreshing, startRefresh] = useTransition();
  const busy = !!doing || refreshing;

  const done = (title: string, body?: string) => {
    toast({ tone: "success", title, body });
    startRefresh(() => {
      setWriting(false);
      setText("");
      setDoing(null);
      router.refresh();
    });
  };

  const send = async (resolve: boolean) => {
    setError(null);
    setDoing(resolve ? "reply-resolve" : "reply");
    const r = await replySupport({ id, reply: text, resolve });
    if (!r.ok) {
      setDoing(null);
      return setError(r.error);
    }
    done(resolve ? "Reply sent and resolved" : "Reply sent", "The vendor sees it in their bell and on their Help page.");
  };

  const move = async (to: "open" | "resolved") => {
    setError(null);
    setDoing(to);
    const r = await setSupportStatus({ id, status: to });
    if (!r.ok) {
      setDoing(null);
      return setError(r.error);
    }
    done(to === "resolved" ? "Marked resolved" : "Reopened", to === "resolved" ? "The vendor was told." : undefined);
  };

  const btn = (primary?: boolean) =>
    `rounded-full px-4 py-2 text-sm font-medium disabled:opacity-50 ${primary ? "bg-pill text-ink hover:bg-white" : "text-fg ring-1 ring-line hover:bg-white/[0.06]"}`;

  if (writing) {
    return (
      <div className="mt-4 space-y-2">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value.slice(0, 3000))}
          rows={4}
          autoFocus
          aria-label="Reply to the vendor"
          placeholder="Your reply goes to the person who wrote in (their bell and Help page)."
          className="w-full rounded-xl border border-line bg-card-2 px-3.5 py-2.5 text-sm text-white placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-viz-line/50"
        />
        {error ? <p role="alert" className="text-sm text-rose-300">{error}</p> : null}
        <div className="flex flex-wrap items-center gap-2">
          {status === "open" ? (
            <button type="button" disabled={busy || text.trim().length < 2} onClick={() => send(true)} className={btn(true)}>
              {doing === "reply-resolve" ? <Busy>Sending…</Busy> : "Send & resolve"}
            </button>
          ) : null}
          <button type="button" disabled={busy || text.trim().length < 2} onClick={() => send(false)} className={btn(status !== "open")}>
            {doing === "reply" ? <Busy>Sending…</Busy> : "Send reply"}
          </button>
          <button type="button" disabled={busy} onClick={() => { setWriting(false); setError(null); }} className="px-2 text-sm text-muted hover:text-white">
            Cancel
          </button>
          <span className="tabular ml-auto text-xs text-muted">{text.length}/3000</span>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-4 flex flex-wrap items-center gap-2">
      <button type="button" disabled={busy} onClick={() => setWriting(true)} className={btn(true)}>
        {hasReply ? "Reply again" : "Reply"}
      </button>
      {status === "open" ? (
        <button type="button" disabled={busy} onClick={() => move("resolved")} className={btn()}>
          {doing === "resolved" ? <Busy>Saving…</Busy> : "Mark resolved"}
        </button>
      ) : (
        <button type="button" disabled={busy} onClick={() => move("open")} className={btn()}>
          {doing === "open" ? <Busy>Saving…</Busy> : "Reopen"}
        </button>
      )}
      {error ? <p role="alert" className="text-sm text-rose-300">{error}</p> : null}
    </div>
  );
}
