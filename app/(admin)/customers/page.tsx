import Link from "next/link";
import { Badge, Card, EmptyState, PageHeader, Pager, SearchBox, Table, row, td, th } from "@/components/ui";
import { requireAdmin } from "@/lib/server/admin";
import { sql } from "@/lib/server/db";
import { likeOf, PAGE_SIZE, pageOf, param } from "@/lib/server/params";
import { formatINR } from "@/lib/format";

export const metadata = { title: "Customers" };

type Customer = { id: number; name: string; email: string | null; status: string; joined: string; bookings: number; spent: string; last_booking: string | null };

export default async function CustomersPage({ searchParams }: PageProps<"/customers">) {
  await requireAdmin();
  const sp = await searchParams;
  const q = param(sp, "q");
  const page = pageOf(sp);
  const like = likeOf(q);

  const list = (await sql`
    SELECT u.id, coalesce(nullif(trim(concat_ws(' ', u.firstname, u.lastname)), ''), '—') AS name, u.email,
           coalesce(u.account_status, 'alive') AS status, to_char(u.created_at, 'DD Mon YYYY') AS joined,
           count(b.id)::int AS bookings,
           coalesce(sum(b.total) FILTER (WHERE b.status <> 'cancelled'), 0)::text AS spent,
           to_char(max(b.created_at), 'DD Mon YYYY') AS last_booking
    FROM users u LEFT JOIN bookings b ON b.user_clerk_id = u.clerk_id
    WHERE ${q} = '' OR u.email ILIKE ${like} OR concat_ws(' ', u.firstname, u.lastname) ILIKE ${like} OR u.id::text = ${q}
    GROUP BY u.id
    ORDER BY u.created_at DESC
    LIMIT ${PAGE_SIZE + 1} OFFSET ${(page - 1) * PAGE_SIZE}`) as Customer[];
  const hasMore = list.length > PAGE_SIZE;

  return (
    <>
      <PageHeader title="Customers" subtitle="People who signed up in the EventMart app. Read-only.">
        <SearchBox value={q} placeholder="Name, email or #id" />
      </PageHeader>
      <Card>
        {list.length === 0 ? (
          <EmptyState title={q ? "No matches" : "No customers yet"} />
        ) : (
          <Table head={<tr><th className={th}>Customer</th><th className={th}>Joined</th><th className={`${th} text-right`}>Bookings</th><th className={`${th} text-right`}>Booked value</th><th className={th}>Last booking</th><th className={th}>Status</th></tr>}>
            {list.slice(0, PAGE_SIZE).map((c) => (
              <tr key={c.id} className={row}>
                <td className={td}><div className="text-white">{c.name}</div><div className="text-xs text-muted">{c.email ?? "—"} · #{c.id}</div></td>
                <td className={`${td} whitespace-nowrap`}>{c.joined}</td>
                <td className={`${td} tabular text-right`}>
                  {c.bookings > 0 ? <Link href={`/bookings?customer=${c.id}`} className="text-brand-secondary hover:underline">{c.bookings}</Link> : 0}
                </td>
                <td className={`${td} tabular text-right`}>{formatINR(Number(c.spent))}</td>
                <td className={`${td} whitespace-nowrap`}>{c.last_booking ?? "—"}</td>
                <td className={td}><Badge tone={c.status === "alive" ? "green" : "gray"}>{c.status === "alive" ? "Active" : c.status}</Badge></td>
              </tr>
            ))}
          </Table>
        )}
        <Pager path="/customers" params={q ? { q } : {}} page={page} hasMore={hasMore} />
      </Card>
    </>
  );
}
