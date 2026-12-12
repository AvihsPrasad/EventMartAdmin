import Link from "next/link";
import { BarChart3, ChevronLeft, ChevronRight } from "lucide-react";
import { formatINR } from "@/lib/format";
import type { CalendarMonth } from "@/lib/server/overview";
import { DeltaPill } from "./ValueChart";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];

export const shiftMonth = (month: string, by: number) => {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};

/** Month grid of confirmed events (by event date). Today is highlighted; event days link to that day's bookings. */
export function EventCalendar({ data, today, hrefFor }: { data: CalendarMonth; today: string; hrefFor: (month: string) => string }) {
  const [y, m] = data.month.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7; // Monday first
  const cells = Math.ceil((lead + daysInMonth) / 7) * 7;
  const byDate = new Map(data.days.map((d) => [d.date, d]));
  const change = data.previousValue > 0 ? ((data.value - data.previousValue) / data.previousValue) * 100 : null;

  return (
    <section className="card flex h-full flex-col p-6 sm:p-7" aria-labelledby="cal-title">
      <div className="flex items-center justify-between">
        <Link href={hrefFor(shiftMonth(data.month, -1))} scroll={false} aria-label="Previous month" className="icon-btn h-11 w-11 text-fg">
          <ChevronLeft size={18} aria-hidden />
        </Link>
        <h2 id="cal-title" className="text-lg font-normal text-white">{MONTHS[m - 1]}, {y}</h2>
        <Link href={hrefFor(shiftMonth(data.month, 1))} scroll={false} aria-label="Next month" className="icon-btn h-11 w-11 text-fg">
          <ChevronRight size={18} aria-hidden />
        </Link>
      </div>

      <div className="mt-6 grid grid-cols-7 gap-1.5 text-center">
        {WEEKDAYS.map((w, i) => <span key={i} className="pb-1.5 text-sm text-muted" aria-hidden>{w}</span>)}
        {Array.from({ length: cells }, (_, i) => {
          const day = i - lead + 1;
          if (day < 1 || day > daysInMonth) return <span key={i} className="hatch aspect-square rounded-[12px]" aria-hidden />;
          const date = `${data.month}-${String(day).padStart(2, "0")}`;
          const ev = byDate.get(date);
          const isToday = date === today;
          const cls = `relative flex aspect-square items-center justify-center rounded-[12px] text-[15px] tabular transition-colors ${
            isToday ? "bar-accent font-medium text-snow" : ev ? "bg-white/[0.07] text-white ring-1 ring-white/10 hover:bg-white/[0.12]" : "bg-white/[0.03] text-fg/90"
          }`;
          const dots = ev ? (
            <span className="absolute bottom-1.5 left-1/2 flex -translate-x-1/2 gap-0.5" aria-hidden>
              {Array.from({ length: Math.min(ev.events, 3) }, (_, k) => <span key={k} className={`h-1 w-1 rounded-full ${isToday ? "bg-snow" : "bg-accent"}`} />)}
            </span>
          ) : isToday ? <span className="absolute bottom-1.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-snow" aria-hidden /> : null;
          const label = `${day} ${MONTHS[m - 1]}${isToday ? ", today" : ""}${ev ? `: ${ev.events} event${ev.events === 1 ? "" : "s"}, ${formatINR(ev.value)}` : ""}`;
          return ev ? (
            <Link key={i} href={`/bookings?tab=all&date=${date}`} className={cls} aria-label={label} title={label}>{day}{dots}</Link>
          ) : (
            <span key={i} className={cls} aria-label={label}>{day}{dots}</span>
          );
        })}
      </div>

      <div className="mt-auto pt-6">
        <div className="flex items-center gap-4 rounded-[22px] border border-line bg-white/[0.02] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
          <span className="icon-btn h-14 w-14 shrink-0 text-fg"><BarChart3 size={20} aria-hidden /></span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="tabular text-[32px] font-light leading-none text-white">{formatINR(data.value)}</span>
              <DeltaPill value={change} />
            </div>
            <p className="mt-1 text-xs text-muted">
              {data.events} event{data.events === 1 ? "" : "s"} in {MONTHS[m - 1]} · vs {formatINR(data.previousValue)} the month before
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
