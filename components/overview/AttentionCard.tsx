import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { formatDate, formatINR } from "@/lib/format";
import type { AttentionItem } from "@/lib/server/overview";

const STATUS: Record<AttentionItem["kind"], { label: string; dot: string }> = {
  review: { label: "In review", dot: "bg-amber-400" },
  cancelled: { label: "Cancelled", dot: "bg-rose-400" },
  suspended: { label: "Suspended", dot: "bg-orange-400" },
};

const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
function ago(date: string, today: string) {
  const d = daysBetween(date, today);
  if (d <= 0) return "today";
  if (d === 1) return "yesterday";
  if (d < 7) return `${d} days ago`;
  if (d < 14) return "1 week ago";
  if (d < 31) return `${Math.floor(d / 7)} weeks ago`;
  return `${Math.floor(d / 30)} month${d >= 60 ? "s" : ""} ago`;
}

const TICKS = 36;

/** What needs an admin: businesses waiting for review, suspensions, recent vendor cancellations. */
export function AttentionCard({ items, live, businesses, today }: { items: AttentionItem[]; live: number; businesses: number; today: string }) {
  const filled = businesses ? Math.round((live / businesses) * TICKS) : 0;
  return (
    <section className="card flex h-full flex-col p-6 sm:p-7" aria-labelledby="attention-title">
      <div className="flex items-start justify-between gap-3">
        <h2 id="attention-title" className="text-2xl font-normal text-white">Needs attention</h2>
        <Link href="/businesses?status=pending" aria-label="Open the review queue" className="icon-btn h-11 w-11 text-fg"><ArrowUpRight size={18} aria-hidden /></Link>
      </div>

      <div className="mt-5 flex items-center gap-4 rounded-full border border-line bg-white/[0.03] px-5 py-3.5" role="img" aria-label={`${live} of ${businesses} businesses are live`}>
        <span className="shrink-0 text-sm text-muted">Live businesses</span>
        <span className="flex h-6 min-w-0 flex-1 items-center" aria-hidden>
          {Array.from({ length: TICKS }, (_, i) => (
            <span key={i} className="flex h-full min-w-0 flex-1 justify-center">
              <span className={`h-full w-[3px] rounded-full ${i < filled ? "bg-amber-300" : "bg-white/15"}`} />
            </span>
          ))}
        </span>
        <span className="tabular shrink-0 text-sm text-white">{live}<span className="text-muted">/{businesses}</span></span>
      </div>

      {items.length === 0 ? (
        <p className="flex flex-1 items-center justify-center py-12 text-sm text-muted">Nothing needs you right now.</p>
      ) : (
        <ul className="mt-3 flex-1">
          {items.map((it) => (
            <li key={`${it.kind}-${it.id}`} className="border-b border-line last:border-0">
              <Link href={it.href} className="grid grid-cols-[minmax(70px,auto)_auto_1fr_auto] items-center gap-3 rounded-xl py-3.5 hover:bg-white/[0.025] sm:gap-4">
                <span className="text-sm leading-tight">
                  <span className="block text-white">{formatDate(it.date).replace(/ \d{4}$/, "")}</span>
                  <span className="block text-xs text-muted">{ago(it.date, today)}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-white/[0.05] px-3 py-1.5 text-xs text-fg ring-1 ring-line">
                  <span className={`h-2 w-2 rounded-full ${STATUS[it.kind].dot}`} aria-hidden /> {STATUS[it.kind].label}
                </span>
                <span className="min-w-0 truncate text-sm text-fg">{it.title}</span>
                <span className="tabular whitespace-nowrap text-right text-sm text-white">{it.amount !== null ? formatINR(it.amount) : (it.who ?? "")}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <Link href="/audit" className="mt-3 inline-flex w-fit items-center gap-1.5 text-sm text-white hover:underline">
        View all activity <ArrowUpRight size={15} aria-hidden />
      </Link>
    </section>
  );
}
