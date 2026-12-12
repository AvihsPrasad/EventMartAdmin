import Link from "next/link";
import { TrendingDown, TrendingUp } from "lucide-react";
import { LinkPending } from "@/components/Busy";
import { formatINR, formatINRCompact } from "@/lib/format";
import { RANGES, type Range, type ValueSeries } from "@/lib/server/overview";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function label(start: string, range: Range) {
  const [y, m, d] = start.split("-").map(Number);
  if (range === "yearly") return String(y);
  if (range === "monthly") return MONTHS[m - 1];
  return `${d} ${MONTHS[m - 1]}`;
}

/** Narrow screens: "N" for months, "17" for weeks, "26" for years. */
function shortLabel(start: string, range: Range) {
  const [y, m, d] = start.split("-").map(Number);
  if (range === "yearly") return `’${String(y).slice(2)}`;
  if (range === "monthly") return MONTHS[m - 1][0];
  return String(d);
}

/** Round the axis top up to a "nice" number so the ticks read cleanly. */
function niceMax(v: number) {
  if (v <= 0) return 4;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((x) => x * p >= v) ?? 10;
  return n * p;
}

const pct = (now: number, before: number) => (before > 0 ? ((now - before) / before) * 100 : null);

export function DeltaPill({ value, className = "" }: { value: number | null; className?: string }) {
  if (value === null || !Number.isFinite(value)) return <span className={`rounded-full bg-white/[0.06] px-2.5 py-1 text-xs text-muted ${className}`}>new</span>;
  const up = value >= 0;
  const Icon = up ? TrendingUp : TrendingDown;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${up ? "bg-emerald-400/90 text-emerald-950" : "bg-rose-400/90 text-rose-950"} ${className}`}>
      <Icon size={13} aria-hidden />
      <span className="sr-only">{up ? "up" : "down"}</span>
      {Math.abs(value).toFixed(1)}%
    </span>
  );
}

/**
 * Booking value over time: hatched bars, the current period highlighted in blue with its change vs the period
 * before. Hover any bar for its value. Single series, so no legend: the title names it.
 */
export function ValueChart({ series, range, hrefFor }: { series: ValueSeries; range: Range; hrefFor: (r: Range) => string }) {
  const { buckets, total, previous } = series;
  const max = niceMax(Math.max(...buckets.map((b) => b.value)));
  const ticks = [max, (max * 3) / 4, max / 2, max / 4, 0];
  const last = buckets.length - 1;
  const lastChange = pct(buckets[last]?.value ?? 0, buckets[last - 1]?.value ?? 0);
  const periodWord = range === "weekly" ? "12 weeks" : range === "monthly" ? "12 months" : "5 years";

  return (
    <section className="card flex h-full flex-col p-6 sm:p-8" aria-labelledby="value-title">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <h2 id="value-title" className="text-2xl font-normal text-white">Booking value</h2>
        <nav aria-label="Period" className="flex rounded-full border border-line bg-white/[0.03] p-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
          {(Object.keys(RANGES) as Range[]).map((r) => (
            <Link
              key={r}
              href={hrefFor(r)}
              scroll={false}
              aria-current={r === range ? "page" : undefined}
              className={`inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-sm transition-colors ${r === range ? "bg-pill font-medium text-ink" : "text-fg/80 hover:text-white"}`}
            >
              {RANGES[r].label}
              <LinkPending />
            </Link>
          ))}
        </nav>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <p className="tabular text-[44px] font-light leading-none tracking-tight text-white sm:text-[52px]">{formatINR(total)}</p>
        <DeltaPill value={pct(total, previous)} />
        <p className="text-sm text-muted">vs {formatINR(previous)} the {periodWord} before</p>
      </div>

      {/* Chart */}
      <div className="mt-8 flex flex-1 gap-3" role="img" aria-label={`Booking value per ${RANGES[range].unit}, last ${periodWord}. Table follows.`}>
        <div className="tabular flex h-[300px] flex-col justify-between pb-0 pr-1 text-right text-sm text-muted" aria-hidden>
          {ticks.map((t) => <span key={t} className="-translate-y-2 leading-none">{formatINRCompact(t)}</span>)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative flex h-[300px] items-end gap-[clamp(6px,1.2vw,16px)] border-b border-line">
            {buckets.map((b, i) => {
              const h = Math.max((b.value / max) * 100, b.value > 0 ? 6 : 2.5);
              const hi = i === last;
              return (
                <div key={b.start} className="group relative flex h-full flex-1 items-end">
                  {/* faint full-height track: keeps the column rhythm when values are small (not data) */}
                  <span className="absolute inset-0 rounded-[16px] bg-white/[0.018] ring-1 ring-inset ring-white/[0.03]" aria-hidden />
                  {hi ? (
                    <span className="absolute left-1/2 z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap pb-2" style={{ bottom: `${h}%` }}>
                      <DeltaPill value={lastChange} className="bg-accent! text-snow! shadow-[0_8px_20px_-6px_rgba(111,143,242,0.7)]" />
                    </span>
                  ) : (
                    <span
                      className="pointer-events-none absolute left-1/2 z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg bg-pill px-2.5 py-1 text-xs font-medium text-ink opacity-0 shadow-lg transition-opacity group-hover:opacity-100"
                      style={{ bottom: `calc(${h}% + 8px)` }}
                    >
                      {formatINR(b.value)} · {b.count} booking{b.count === 1 ? "" : "s"}
                    </span>
                  )}
                  <div
                    title={`${label(b.start, range)}: ${formatINR(b.value)} (${b.count} booking${b.count === 1 ? "" : "s"})`}
                    className={`relative w-full rounded-[16px] transition-[filter] ${hi ? "bar-accent" : "hatch border border-white/[0.06] group-hover:brightness-150"}`}
                    style={{ height: `${h}%` }}
                  >
                    {b.value > 0 && !hi ? <span className="absolute left-1/2 top-2.5 h-[3px] w-1/3 -translate-x-1/2 rounded-full bg-white/70" aria-hidden /> : null}
                    {hi && h > 18 ? (
                      <span className="tabular absolute inset-x-0 bottom-3 text-center text-xs font-medium text-snow">{formatINRCompact(b.value)}</span>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-3 flex gap-[clamp(6px,1.2vw,16px)]" aria-hidden>
            {buckets.map((b, i) => (
              <span key={b.start} className={`flex-1 truncate text-center text-xs sm:text-sm ${i === last ? "text-white" : "text-muted"}`}>
                <span className="sm:hidden">{shortLabel(b.start, range)}</span>
                <span className="hidden sm:inline">{label(b.start, range)}</span>
              </span>
            ))}
          </div>
        </div>
      </div>

      <table className="sr-only">
        <caption>Booking value per {RANGES[range].unit}</caption>
        <thead><tr><th>Period</th><th>Value</th><th>Bookings</th></tr></thead>
        <tbody>
          {buckets.map((b) => <tr key={b.start}><td>{label(b.start, range)}</td><td>{formatINR(b.value)}</td><td>{b.count}</td></tr>)}
        </tbody>
      </table>
    </section>
  );
}
