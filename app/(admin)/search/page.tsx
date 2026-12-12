import Link from "next/link";
import { Badge, BOOKING_STATUS, BUSINESS_STATUS, Card, CardTitle, EmptyState, PageHeader, SearchBox } from "@/components/ui";
import { requireAdmin } from "@/lib/server/admin";
import { sql } from "@/lib/server/db";
import { likeOf, param } from "@/lib/server/params";
import { formatDate, formatINR } from "@/lib/format";

export const metadata = { title: "Search" };

type Biz = { v_id: number; name: string; city: string | null; status: string };
type Bk = { ref: string; event_date: string; status: string; total: string; business: string | null };
type Cu = { id: number; name: string; email: string | null };

/** One search box across businesses (name / city / #id), bookings (ref / contact) and customers (name / email). */
export default async function SearchPage({ searchParams }: PageProps<"/search">) {
  await requireAdmin();
  const q = param(await searchParams, "q");
  const like = likeOf(q);

  const [biz, bookings, customers] = q
    ? ((await Promise.all([
        sql`SELECT v_id, trim(brandname) AS name, city, status FROM vendors
            WHERE brandname ILIKE ${like} OR city ILIKE ${like} OR v_id::text = ${q.replace(/^#/, "")}
            ORDER BY status = 'pending' DESC, brandname LIMIT 8`,
        sql`SELECT b.ref, to_char(b.event_date, 'YYYY-MM-DD') AS event_date, b.status, b.total::text, trim(v.brandname) AS business
            FROM bookings b LEFT JOIN vendors v ON v.v_id = b.vendor_id LEFT JOIN users u ON u.clerk_id = b.user_clerk_id
            WHERE b.ref ILIKE ${like} OR b.contact_name ILIKE ${like} OR u.email ILIKE ${like}
            ORDER BY b.event_date DESC LIMIT 8`,
        sql`SELECT id, coalesce(nullif(trim(concat_ws(' ', firstname, lastname)), ''), 'Customer #' || id) AS name, email FROM users
            WHERE email ILIKE ${like} OR concat_ws(' ', firstname, lastname) ILIKE ${like} OR id::text = ${q}
            ORDER BY created_at DESC LIMIT 8`,
      ])) as [Biz[], Bk[], Cu[]])
    : [[], [], []];

  const none = q && !biz.length && !bookings.length && !customers.length;
  const row = "flex items-center justify-between gap-3 border-t border-line px-6 py-3.5 text-sm hover:bg-white/[0.03]";

  return (
    <>
      <PageHeader title="Search" subtitle={q ? `Results for “${q}”` : "Search businesses, bookings and customers."}>
        <SearchBox value={q} placeholder="Name, ref, email or #id" />
      </PageHeader>

      {!q ? null : none ? (
        <Card><EmptyState title="No matches" body="Try a business name, a booking ref like EM9X2K4P, or a customer’s email." /></Card>
      ) : (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-3 [&>*]:min-w-0">
          <Card>
            <CardTitle className="px-6 pb-3 pt-6">Businesses <span className="text-sm text-muted">{biz.length}</span></CardTitle>
            {biz.map((b) => (
              <Link key={b.v_id} href={`/businesses?status=${b.status}&q=${b.v_id}`} className={row}>
                <span className="min-w-0"><span className="block truncate text-white">{b.name}</span><span className="text-xs text-muted">{b.city ?? "—"} · #{b.v_id}</span></span>
                <Badge tone={BUSINESS_STATUS[b.status]?.tone ?? "gray"}>{BUSINESS_STATUS[b.status]?.label ?? b.status}</Badge>
              </Link>
            ))}
            {!biz.length ? <p className="border-t border-line px-6 py-5 text-sm text-muted">None</p> : null}
          </Card>
          <Card>
            <CardTitle className="px-6 pb-3 pt-6">Bookings <span className="text-sm text-muted">{bookings.length}</span></CardTitle>
            {bookings.map((b) => (
              <Link key={b.ref} href={`/bookings?tab=all&q=${b.ref}`} className={row}>
                <span className="min-w-0"><span className="tabular block text-white">{b.ref}</span><span className="block truncate text-xs text-muted">{b.business ?? "—"} · {formatDate(b.event_date)} · {formatINR(Number(b.total))}</span></span>
                <Badge tone={BOOKING_STATUS[b.status]?.tone ?? "gray"}>{BOOKING_STATUS[b.status]?.label ?? b.status}</Badge>
              </Link>
            ))}
            {!bookings.length ? <p className="border-t border-line px-6 py-5 text-sm text-muted">None</p> : null}
          </Card>
          <Card>
            <CardTitle className="px-6 pb-3 pt-6">Customers <span className="text-sm text-muted">{customers.length}</span></CardTitle>
            {customers.map((c) => (
              <Link key={c.id} href={`/customers?q=${c.id}`} className={row}>
                <span className="min-w-0"><span className="block truncate text-white">{c.name}</span><span className="block truncate text-xs text-muted">{c.email ?? "—"} · #{c.id}</span></span>
              </Link>
            ))}
            {!customers.length ? <p className="border-t border-line px-6 py-5 text-sm text-muted">None</p> : null}
          </Card>
        </div>
      )}
    </>
  );
}
