import Link from "next/link";
import Form from "next/form";
import { FormPending, LinkPending } from "./Busy";

/**
 * Intro row under the top bar. The page title itself is the top bar's h1 (AdminTopBar), so `title` is only
 * used as an accessible label for the row; the subtitle and actions are what show.
 */
export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: React.ReactNode }) {
  if (!subtitle && !children) return null;
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-4" aria-label={title} role="group">
      {subtitle ? <p className="text-sm text-muted">{subtitle}</p> : <span />}
      {children}
    </div>
  );
}

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`card ${className}`}>{children}</section>;
}

export function CardTitle({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <h2 className={`text-lg font-medium text-white ${className}`}>{children}</h2>;
}

export function Segmented({ items, label }: { items: { href: string; label: string; active: boolean; count?: number }[]; label: string }) {
  return (
    <nav className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-full border border-line bg-white/[0.03] p-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]" aria-label={label}>
      {items.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          aria-current={i.active ? "page" : undefined}
          className={`whitespace-nowrap rounded-full px-5 py-2 text-sm transition-colors ${
            i.active ? "bg-pill font-medium text-ink shadow-[0_6px_20px_-8px_rgba(255,255,255,0.5)]" : "text-fg/80 hover:text-white"
          }`}
        >
          {i.label}
          {i.count !== undefined ? <span className={`tabular ml-1.5 ${i.active ? "text-ink/60" : "text-muted"}`}>{i.count}</span> : null}
          <LinkPending className="ml-1.5 inline text-muted" />
        </Link>
      ))}
    </nav>
  );
}

export function EmptyState({ title, body }: { title: string; body?: string }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <p className="font-medium text-white">{title}</p>
      {body ? <p className="mt-1 max-w-sm text-sm text-muted">{body}</p> : null}
    </div>
  );
}

const TONES = {
  green: "bg-emerald-400/15 text-emerald-300 ring-emerald-300/30",
  amber: "bg-amber-400/15 text-amber-200 ring-amber-300/30",
  red: "bg-rose-500/15 text-rose-300 ring-rose-400/30",
  sky: "bg-sky-400/15 text-sky-200 ring-sky-300/25",
  gray: "bg-white/[0.06] text-muted ring-white/15",
} as const;
export type Tone = keyof typeof TONES;

export function Badge({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${TONES[tone]}`}>{children}</span>;
}

export const BUSINESS_STATUS: Record<string, { label: string; tone: Tone }> = {
  pending: { label: "In review", tone: "amber" },
  alive: { label: "Live", tone: "green" },
  inactive: { label: "Inactive / rejected", tone: "gray" },
  suspended: { label: "Suspended", tone: "red" },
};

export const BOOKING_STATUS: Record<string, { label: string; tone: Tone }> = {
  confirmed: { label: "Confirmed", tone: "green" },
  cancelled: { label: "Cancelled", tone: "red" },
  completed: { label: "Completed", tone: "sky" },
};

/** Simple data table wrapper: horizontal scroll on small screens. */
export function Table({ head, children }: { head: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-muted">{head}</thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export const th = "px-6 py-3.5 font-normal";
export const td = "px-6 py-4";
export const row = "border-t border-line hover:bg-white/[0.03]";

/** Newer / older page links. `params` are kept; `page` is 1-based. */
export function Pager({ path, params, page, hasMore }: { path: string; params: Record<string, string>; page: number; hasMore: boolean }) {
  if (page === 1 && !hasMore) return null;
  const href = (p: number) => `${path}?${new URLSearchParams({ ...params, page: String(p) })}`;
  const cls = "rounded-full px-4 py-1.5 text-sm ring-1 ring-line hover:bg-white/[0.05]";
  return (
    <nav aria-label="Pages" className="flex items-center justify-end gap-2 px-5 py-4">
      {page > 1 ? <Link href={href(page - 1)} className={`${cls} inline-flex items-center gap-1.5`}>Previous <LinkPending /></Link> : null}
      <span className="tabular text-sm text-muted">Page {page}</span>
      {hasMore ? <Link href={href(page + 1)} className={`${cls} inline-flex items-center gap-1.5`}>Next <LinkPending /></Link> : null}
    </nav>
  );
}

/** Search box that keeps the other query params. */
export function SearchBox({ name = "q", value, placeholder, keep = {} }: { name?: string; value: string; placeholder: string; keep?: Record<string, string> }) {
  return (
    <Form action="" className="relative flex gap-2" role="search">
      {Object.entries(keep).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <input
        name={name}
        defaultValue={value}
        placeholder={placeholder}
        aria-label={placeholder}
        className="h-11 w-64 rounded-full border border-line bg-white/[0.03] py-2 pl-4 pr-9 text-sm text-white placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/50"
      />
      <FormPending className="absolute right-3 top-1/2 -translate-y-1/2 text-muted" />
    </Form>
  );
}
