import Link from "next/link";
import { Badge, BOOKING_STATUS, Card, EmptyState, PageHeader, Pager, SearchBox, Segmented, Table, row, td, th } from "@/components/ui";
import { requireAdmin } from "@/lib/server/admin";
import { sql } from "@/lib/server/db";
import { likeOf, PAGE_SIZE, pageOf, param } from "@/lib/server/params";
import { formatDate, formatINR } from "@/lib/format";

export const metadata = { title: "Bookings" };

const TABS = { upcoming: "Upcoming", past: "Past", cancelled: "Cancelled", all: "All" } as const;
type Tab = keyof typeof TABS;
type Booking = {
  id: number; ref: string; event_date: string; status: string; total: string; amount_paid: string | null; pay_option: string | null;
  source: string | null; cancelled_by: string | null; cancel_reason: string | null; customer: string | null; customer_id: number | null; business: string | null; vendor_id: number; booked: string;
};

export default async function BookingsPage({ searchParams }: PageProps<"/bookings">) {
  await requireAdmin();
  const sp = await searchParams;
  const tab: Tab = (param(sp, "tab") in TABS ? param(sp, "tab") : "upcoming") as Tab;
  const q = param(sp, "q");
  const customer = Number.parseInt(param(sp, "customer", 10), 10) || null;
  const vendor = Number.parseInt(param(sp, "vendor", 10), 10) || null;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(param(sp, "date", 10)) ? param(sp, "date", 10) : null;
  const page = pageOf(sp);
  const like = likeOf(q);

  const tabWhere = {
    upcoming: sql`b.status = 'confirmed' AND b.event_date >= current_date`,
    past: sql`b.status <> 'cancelled' AND b.event_date < current_date`,
    cancelled: sql`b.status = 'cancelled'`,
    all: sql`true`,
  }[tab];

  const list = (await sql`
    SELECT b.id, b.ref, to_char(b.event_date, 'YYYY-MM-DD') AS event_date, b.status, b.total::text, b.amount_paid::text, b.pay_option, b.source, b.cancelled_by, b.cancel_reason,
           coalesce(nullif(trim(concat_ws(' ', u.firstname, u.lastname)), ''), b.contact_name, u.email, 'Customer #' || u.id) AS customer, u.id AS customer_id,
           trim(v.brandname) AS business, b.vendor_id, to_char(b.created_at, 'DD Mon YYYY') AS booked
    FROM bookings b
    LEFT JOIN users u ON u.clerk_id = b.user_clerk_id
    LEFT JOIN vendors v ON v.v_id = b.vendor_id
    WHERE ${tabWhere}
      AND (${customer}::int IS NULL OR u.id = ${customer})
      AND (${vendor}::int IS NULL OR b.vendor_id = ${vendor})
      AND (${date}::date IS NULL OR b.event_date = ${date}::date)
      AND (${q} = '' OR b.ref ILIKE ${like} OR v.brandname ILIKE ${like} OR u.email ILIKE ${like} OR b.contact_name ILIKE ${like})
    ORDER BY ${tab === "upcoming" ? sql`b.event_date ASC` : sql`b.event_date DESC`}, b.id DESC
    LIMIT ${PAGE_SIZE + 1} OFFSET ${(page - 1) * PAGE_SIZE}`) as Booking[];
  const hasMore = list.length > PAGE_SIZE;

  const keep: Record<string, string> = { tab };
  if (customer) keep.customer = String(customer);
  if (vendor) keep.vendor = String(vendor);
  if (date) keep.date = date;
  const withKeep = (extra: Record<string, string>) => `/bookings?${new URLSearchParams({ ...keep, ...extra })}`;

  return (
    <>
      <PageHeader
        title="Bookings"
        subtitle={date ? `Events on ${formatDate(date)}.` : customer ? `Filtered to customer #${customer}.` : vendor ? `Filtered to business #${vendor}.` : "All bookings across every business. Read-only."}
      >
        <SearchBox value={q} placeholder="Ref, business or customer" keep={keep} />
      </PageHeader>
      <div className="flex flex-wrap items-center gap-3">
        <Segmented label="Bookings" items={(Object.keys(TABS) as Tab[]).map((t) => ({ href: withKeep({ tab: t }), label: TABS[t], active: t === tab }))} />
        {customer || vendor || date ? <Link href={`/bookings?tab=${tab}`} className="text-sm text-brand-secondary hover:underline">Clear filter</Link> : null}
      </div>
      <Card className="mt-5">
        {list.length === 0 ? (
          <EmptyState title={q ? "No matches" : "No bookings here"} />
        ) : (
          <Table head={<tr><th className={th}>Ref</th><th className={th}>Event date</th><th className={th}>Business</th><th className={th}>Customer</th><th className={`${th} text-right`}>Total</th><th className={`${th} text-right`}>Paid</th><th className={th}>Status</th></tr>}>
            {list.slice(0, PAGE_SIZE).map((b) => (
              <tr key={b.id} className={row}>
                <td className={td}><div className="tabular text-white">{b.ref}</div><div className="text-xs text-muted">Booked {b.booked}{b.source && b.source !== "app" ? ` · ${b.source}` : ""}</div></td>
                <td className={`${td} whitespace-nowrap`}>{formatDate(b.event_date)}</td>
                <td className={td}><Link href={withKeep({ vendor: String(b.vendor_id) })} className="hover:underline">{b.business ?? `#${b.vendor_id}`}</Link></td>
                <td className={td}>{b.customer_id ? <Link href={withKeep({ customer: String(b.customer_id) })} className="hover:underline">{b.customer ?? "—"}</Link> : (b.customer ?? "—")}</td>
                <td className={`${td} tabular text-right`}>{formatINR(Number(b.total))}</td>
                <td className={`${td} tabular text-right`}>{formatINR(Number(b.amount_paid ?? 0))}<div className="text-xs text-muted">{b.pay_option ?? ""}</div></td>
                <td className={td}>
                  <Badge tone={BOOKING_STATUS[b.status]?.tone ?? "gray"}>{BOOKING_STATUS[b.status]?.label ?? b.status}</Badge>
                  {b.status === "cancelled" && b.cancelled_by ? (
                    <div className="mt-1 max-w-[16rem] text-xs text-muted">
                      by {b.cancelled_by === "vendor" ? "business" : b.cancelled_by}{b.cancel_reason ? `: ${b.cancel_reason}` : ""}
                    </div>
                  ) : null}
                </td>
              </tr>
            ))}
          </Table>
        )}
        <Pager path="/bookings" params={{ ...keep, ...(q ? { q } : {}) }} page={page} hasMore={hasMore} />
      </Card>
    </>
  );
}
