import { Badge, BUSINESS_STATUS, Card, EmptyState, PageHeader, SearchBox, Segmented, Table, row, td, th } from "@/components/ui";
import { canWrite, requireAdmin } from "@/lib/server/admin";
import { sql } from "@/lib/server/db";
import { StatusActions } from "./StatusActions";

export const metadata = { title: "Businesses" };

const TABS = ["pending", "alive", "suspended", "inactive"] as const;
type Biz = {
  v_id: number; brandname: string; category: string | null; city: string | null; phonenumber: string | null; email: string | null;
  status: string; is_demo: boolean; created: string; owner: string | null; reason: string | null;
};

export default async function BusinessesPage({ searchParams }: PageProps<"/businesses">) {
  const admin = await requireAdmin();
  const sp = await searchParams;
  const status = TABS.includes(sp.status as (typeof TABS)[number]) || sp.status === "all" ? (sp.status as string) : "pending";
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 80) : "";
  const like = `%${q.replace(/[\\%_]/g, "\\$&")}%`;

  const [counts, list] = (await Promise.all([
    sql`SELECT status, count(*)::int AS n FROM vendors GROUP BY status`,
    sql`SELECT v.v_id, trim(v.brandname) AS brandname, c.title AS category, v.city, v.phonenumber, v.email, v.status,
               coalesce(v.is_demo, false) AS is_demo, to_char(v.created_at, 'DD Mon YYYY') AS created,
               (SELECT coalesce(nullif(trim(concat_ws(' ', vu.firstname, vu.lastname)), ''), vu.email)
                  FROM vendor_members m JOIN vendor_users vu ON vu.id = m.vendor_user_id
                 WHERE m.vendor_id = v.v_id AND m.role = 'owner' ORDER BY m.created_at LIMIT 1) AS owner,
               (SELECT a.after->>'reason' FROM audit_log a
                 WHERE a.entity = 'vendor' AND a.entity_id = v.v_id::text AND a.after ? 'reason'
                 ORDER BY a.created_at DESC LIMIT 1) AS reason
        FROM vendors v LEFT JOIN category c ON c.id = v.cat_id
        WHERE (${status} = 'all' OR v.status = ${status})
          AND (${q} = '' OR v.brandname ILIKE ${like} OR v.city ILIKE ${like} OR v.v_id::text = ${q})
        ORDER BY ${status === "pending" ? sql`v.created_at ASC` : sql`v.created_at DESC`}
        LIMIT 200`,
  ])) as [{ status: string; n: number }[], Biz[]];
  const count = Object.fromEntries(counts.map((c) => [c.status, c.n]));
  const writable = canWrite(admin.role);

  return (
    <>
      <PageHeader title="Businesses" subtitle={status === "pending" ? "Oldest first. Approving makes a business visible and bookable in the app." : undefined}>
        <SearchBox value={q} placeholder="Name, city or #id" keep={{ status }} />
      </PageHeader>

      <Segmented
        label="Status"
        items={TABS.map((s) => ({ href: `/businesses?status=${s}`, label: BUSINESS_STATUS[s].label, active: s === status, count: count[s] ?? 0 }))}
      />

      <Card className="mt-5">
        {list.length === 0 ? (
          <EmptyState title={q ? "No matches" : status === "pending" ? "Nothing waiting for review" : "No businesses here"} />
        ) : (
          <Table
            head={<tr><th className={th}>Business</th><th className={th}>Owner</th><th className={th}>Contact</th><th className={th}>Created</th><th className={th}>Status</th>{writable ? <th className={`${th} text-right`}>Actions</th> : null}</tr>}
          >
            {list.map((b) => (
              <tr key={b.v_id} className={`${row} align-top`}>
                <td className={td}>
                  <div className="text-white">{b.brandname} {b.is_demo ? <Badge tone="gray">Demo</Badge> : null}</div>
                  <div className="text-xs text-muted">{b.category ?? "—"} · {b.city ?? "—"} · #{b.v_id}</div>
                </td>
                <td className={td}>{b.owner ?? <span className="text-muted">No owner linked</span>}</td>
                <td className={td}><div className="tabular">{b.phonenumber ?? "—"}</div><div className="text-xs text-muted">{b.email ?? ""}</div></td>
                <td className={`${td} whitespace-nowrap`}>{b.created}</td>
                <td className={td}>
                  <Badge tone={BUSINESS_STATUS[b.status]?.tone ?? "gray"}>{BUSINESS_STATUS[b.status]?.label ?? b.status}</Badge>
                  {b.reason && b.status !== "alive" ? <div className="mt-1 max-w-[16rem] text-xs text-muted">“{b.reason}”</div> : null}
                </td>
                {writable ? <td className={`${td} text-right`}><StatusActions id={b.v_id} name={b.brandname} status={b.status} /></td> : null}
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </>
  );
}
