"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, Lightbulb } from "lucide-react";
import { formatINR, formatINRCompact } from "@/lib/format";

type Slice = { name: string; value: number; count: number };

/** Fixed categorical order (validated palette, dark mode). "Other" is always the neutral. Colour follows rank here by design: slices are re-sorted per window. */
const SERIES = ["var(--color-viz-1)", "var(--color-viz-2)", "var(--color-viz-3)", "var(--color-viz-4)", "var(--color-viz-5)"];
const colorOf = (s: Slice, i: number) => (s.name === "Other" ? "var(--color-viz-other)" : SERIES[i % SERIES.length]);

const R = 92;
const STROKE = 26;
const C = 2 * Math.PI * R;
const GAP_PX = 10; // px of ring between segments (plus round caps) — the 2px surface gap, scaled for a thick ring

/**
 * Booking value by category: a ring with gaps between segments, the total in the middle, hover (or focus) a
 * segment or legend row for its value and share. Legend always present; a sentence states the main takeaway.
 */
export function CategoryDonut({ slices, windowLabel, windows, insight }: { slices: Slice[]; windowLabel: string; windows: { label: string; href: string; active: boolean }[]; insight: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const total = slices.reduce((a, s) => a + s.value, 0);
  const GAP = slices.filter((s) => s.value > 0).length > 1 ? GAP_PX : 0; // one slice: a closed ring

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !menu.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const lens = slices.map((s) => (total ? (s.value / total) * C : 0));
  const arcs = lens.map((len, i) => {
    const start = lens.slice(0, i).reduce((a, b) => a + b, 0);
    return { i, start, len, mid: start + len / 2 };
  });
  const active = hover !== null ? slices[hover] : null;
  const activeArc = hover !== null ? arcs[hover] : null;
  // Tooltip anchor: the hovered segment's midpoint on the ring (SVG starts at 12 o'clock, clockwise).
  const tip = activeArc
    ? (() => {
        const a = (activeArc.mid / C) * 2 * Math.PI - Math.PI / 2;
        return { x: 50 + ((R + 6) / 240) * 100 * Math.cos(a), y: 50 + ((R + 6) / 240) * 100 * Math.sin(a) };
      })()
    : null;

  return (
    <section className="card flex h-full flex-col p-6 sm:p-7" aria-labelledby="donut-title">
      <div className="flex items-start justify-between gap-3">
        <h2 id="donut-title" className="text-2xl font-normal text-white">By category</h2>
        <div ref={menu} className="relative">
          <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="menu" className="flex h-11 items-center gap-2 rounded-full border border-line bg-white/[0.03] px-4 text-sm text-fg hover:bg-white/[0.06]">
            {windowLabel} <ChevronDown size={15} aria-hidden />
          </button>
          {open ? (
            <div role="menu" className="absolute right-0 top-full z-40 mt-2 w-44 rounded-2xl border border-line bg-card p-1.5 shadow-2xl shadow-black/60">
              {windows.map((w) => (
                <Link key={w.label} role="menuitem" href={w.href} scroll={false} onClick={() => setOpen(false)} className={`block rounded-xl px-3 py-2 text-sm hover:bg-white/[0.06] ${w.active ? "text-white" : "text-fg/80"}`}>
                  {w.label}
                </Link>
              ))}
            </div>
          ) : null}
        </div>
      </div>

      {total === 0 ? (
        <p className="flex flex-1 items-center justify-center py-16 text-sm text-muted">No bookings in this period.</p>
      ) : (
        <div className="mt-4 flex flex-1 flex-wrap items-center gap-6">
          <div className="relative mx-auto w-[200px] shrink-0">
            <svg viewBox="0 0 240 240" className="w-full -rotate-0" role="img" aria-label={`Booking value by category, total ${formatINR(total)}`}>
              <circle cx="120" cy="120" r={R} fill="none" stroke="currentColor" className="text-white/5" strokeWidth={STROKE} />
              {arcs.map((a) => {
                const visible = Math.max(a.len - GAP, 0.01);
                return (
                  <circle
                    key={a.i}
                    cx="120"
                    cy="120"
                    r={R}
                    fill="none"
                    stroke={colorOf(slices[a.i], a.i)}
                    strokeWidth={hover === a.i ? STROKE + 6 : STROKE}
                    strokeLinecap={a.len > GAP * 2 ? "round" : "butt"}
                    strokeDasharray={`${visible} ${C - visible}`}
                    strokeDashoffset={-(a.start + GAP / 2)}
                    transform="rotate(-90 120 120)"
                    opacity={hover === null || hover === a.i ? 1 : 0.35}
                    className="cursor-pointer outline-none transition-[stroke-width,opacity]"
                    tabIndex={0}
                    aria-label={`${slices[a.i].name}: ${formatINR(slices[a.i].value)}, ${Math.round((slices[a.i].value / total) * 100)}%`}
                    onMouseEnter={() => setHover(a.i)}
                    onMouseLeave={() => setHover(null)}
                    onFocus={() => setHover(a.i)}
                    onBlur={() => setHover(null)}
                  />
                );
              })}
            </svg>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="tabular text-[30px] font-light leading-none text-white">{formatINRCompact(active ? active.value : total)}</span>
              <span className="mt-1.5 max-w-[120px] truncate text-sm text-muted">{active ? active.name : "Total"}</span>
            </div>
            {active && tip ? (
              <span
                className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-xl border border-line bg-card-2 px-2.5 py-1.5 text-xs text-white shadow-xl"
                style={{ left: `${tip.x}%`, top: `${tip.y}%` }}
              >
                {formatINR(active.value)} ({Math.round((active.value / total) * 100)}%)
              </span>
            ) : null}
          </div>

          <ul className="min-w-[150px] flex-1 space-y-1">
            {slices.map((s, i) => (
              <li key={s.name}>
                <button
                  type="button"
                  onMouseEnter={() => setHover(i)}
                  onMouseLeave={() => setHover(null)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(null)}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-1.5 py-1 text-left text-sm ${hover === i ? "bg-white/[0.05] text-white" : "text-fg/85"}`}
                >
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: colorOf(s, i) }} aria-hidden />
                  <span className="flex-1 truncate">{s.name}</span>
                  <span className="tabular text-xs text-muted">{Math.round((s.value / total) * 100)}%</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="mt-5 flex items-start gap-3 rounded-[18px] bg-white/[0.035] px-4 py-3.5 text-sm text-fg/85 ring-1 ring-line">
        <Lightbulb size={18} className="mt-0.5 shrink-0 text-muted" aria-hidden />
        {insight}
      </p>
    </section>
  );
}
