import Form from "next/form";
import Link from "next/link";
import { ArrowUpRight, Send, Sparkles } from "lucide-react";
import { FormPending } from "@/components/Busy";
import { formatINR } from "@/lib/format";
import type { Glance } from "@/lib/server/overview";

/** Plain-language summary built from the numbers (no AI involved), two key counts, and a quick search. */
export function GlanceCard({ g, monthValue, monthChange }: { g: Glance; monthValue: number; monthChange: number | null }) {
  const s = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  const lines = [
    `Booking value this month is ${formatINR(monthValue)}${monthChange === null ? "" : `, ${monthChange >= 0 ? "up" : "down"} ${Math.abs(monthChange).toFixed(0)}% on last month`}.`,
    g.newBookings7 ? `${s(g.newBookings7, "new booking")} came in this week, and ${s(g.upcoming7, "event")} ${g.upcoming7 === 1 ? "is" : "are"} coming up in the next 7 days.` : `No new bookings this week; ${s(g.upcoming7, "event")} in the next 7 days.`,
    g.pending ? `${s(g.pending, "business", "businesses")} ${g.pending === 1 ? "is" : "are"} waiting for review${g.oldestPendingDays ? ` (oldest ${s(g.oldestPendingDays, "day")})` : ""}.` : "The review queue is clear.",
    g.vendorCancelled30 ? `Vendors cancelled ${s(g.vendorCancelled30, "booking")} in the last 30 days; follow up with those customers.` : "No vendor cancellations in the last 30 days.",
  ];

  return (
    <section className="card flex h-full flex-col p-6 sm:p-7" aria-labelledby="glance-title">
      <div className="flex items-start justify-between gap-3">
        <h2 id="glance-title" className="flex items-center gap-2.5 text-2xl font-normal text-white">
          <Sparkles size={22} className="text-accent" aria-hidden /> At a glance
        </h2>
        <Link href="/audit" aria-label="Open the audit log" className="icon-btn h-11 w-11 text-fg"><ArrowUpRight size={18} aria-hidden /></Link>
      </div>

      <p className="mt-5 text-base text-white">Summary</p>
      <p className="mt-2 text-sm leading-relaxed text-muted">{lines.join(" ")}</p>

      <div className="mt-5 grid grid-cols-2 gap-3">
        <Link href="/businesses?status=pending" className="rounded-[20px] bg-white/[0.035] p-4 ring-1 ring-line hover:bg-white/[0.06]">
          <p className="text-sm text-muted">Waiting for review</p>
          <p className="mt-3 flex items-center gap-2">
            <span className="tabular text-[34px] font-light leading-none text-white">{g.pending}</span>
            <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${g.pending ? "bg-amber-400 text-amber-950" : "bg-emerald-400 text-emerald-950"}`}>
              {g.pending ? "Pending" : "Clear"}
            </span>
          </p>
        </Link>
        <Link href="/bookings?tab=upcoming" className="rounded-[20px] bg-white/[0.035] p-4 ring-1 ring-line hover:bg-white/[0.06]">
          <p className="text-sm text-muted">Upcoming events</p>
          <p className="mt-3 flex items-center gap-2">
            <span className="tabular text-[34px] font-light leading-none text-white">{g.upcomingAll}</span>
            <span className="rounded-full bg-emerald-400 px-2 py-0.5 text-xs font-medium text-emerald-950">Confirmed</span>
          </p>
        </Link>
      </div>

      <Form action="/search" role="search" className="relative mt-auto pt-5">
        <input
          name="q"
          maxLength={80}
          placeholder="Find a business, booking ref or customer…"
          aria-label="Search businesses, bookings and customers"
          className="h-13 w-full rounded-full border border-line bg-white/[0.03] pl-5 pr-14 text-sm text-white placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/50"
        />
        <FormPending className="absolute right-14 top-[calc(50%+10px)] -translate-y-1/2 text-muted" />
        <button type="submit" aria-label="Search" className="absolute right-2 top-[calc(50%+10px)] flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-fg hover:bg-white/10">
          <Send size={17} aria-hidden />
        </button>
      </Form>
    </section>
  );
}
