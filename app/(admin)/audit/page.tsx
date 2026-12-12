import Link from "next/link";
import { Card, EmptyState, PageHeader, Pager, SearchBox, Segmented, Table, row, td, th } from "@/components/ui";
import { requireAdmin } from "@/lib/server/admin";
import { sql } from "@/lib/server/db";
import { likeOf, PAGE_SIZE, pageOf, param } from "@/lib/server/params";

export const metadata = { title: "Audit log" };

const ACTORS = { all: "Everyone", admin: "Admins", vendor_user: "Vendors", customer: "Customers", system: "System" } as const;
type Actor = keyof typeof ACTORS;
type Entry = {
  id: number; at: string; actor_type: string; actor: string | null; action: string; entity: string; entity_id: string | null;
  vendor_id: number | null; business: string | null; before: unknown; after: unknown;
};

/** Read-only, newest first. The audit log is append-only: nothing here edits or deletes it. */
export default async function AuditPage({ searchParams }: PageProps<"/audit">) {
  await requireAdmin();
  const sp = await searchParams;
  const actor: Actor = (param(sp, "actor") in ACTORS ? param(sp, "actor") : "all") as Actor;
  const q = param(sp, "q");
  const page = pageOf(sp);
  const like = likeOf(q);

  const list = (await sql`
    SELECT a.id, to_char(a.created_at AT TIME ZONE 'Asia/Kolkata', 'DD Mon YYYY, HH24:MI') AS at, a.actor_type,
           coalesce(au.name, vu.email, a.actor_id) AS actor, a.action, a.entity, a.entity_id, a.vendor_id, trim(v.brandname) AS business,
           a.before, a.after
    FROM audit_log a
    LEFT JOIN admin_users au ON a.actor_type = 'admin' AND au.id = a.actor_id
    LEFT JOIN vendor_users vu ON a.actor_type = 'vendor_user' AND vu.id::text = a.actor_id
    LEFT JOIN vendors v ON v.v_id = a.vendor_id
    WHERE (${actor} = 'all' OR a.actor_type = ${actor})
      AND (${q} = '' OR a.action ILIKE ${like} OR v.brandname ILIKE ${like} OR au.name ILIKE ${like} OR vu.email ILIKE ${like} OR a.entity_id = ${q})
    ORDER BY a.created_at DESC, a.id DESC
    LIMIT ${PAGE_SIZE + 1} OFFSET ${(page - 1) * PAGE_SIZE}`) as Entry[];
  const hasMore = list.length > PAGE_SIZE;

  return (
    <>
      <PageHeader title="Audit log" subtitle="Every change made by admins, vendors and scripts. Times are IST.">
        <SearchBox value={q} placeholder="Action, business, person or id" keep={{ actor }} />
      </PageHeader>
      <Segmented label="Actor" items={(Object.keys(ACTORS) as Actor[]).map((a) => ({ href: `/audit?actor=${a}`, label: ACTORS[a], active: a === actor }))} />
      <Card className="mt-5">
        {list.length === 0 ? (
          <EmptyState title="No entries" />
        ) : (
          <Table head={<tr><th className={th}>When</th><th className={th}>Who</th><th className={th}>Action</th><th className={th}>Business</th><th className={th}>Change</th></tr>}>
            {list.slice(0, PAGE_SIZE).map((e) => (
              <tr key={e.id} className={`${row} align-top`}>
                <td className={`${td} whitespace-nowrap text-muted`}>{e.at}</td>
                <td className={td}><div className="max-w-[14rem] truncate text-white">{e.actor ?? "—"}</div><div className="text-xs text-muted">{e.actor_type.replace("_", " ")}</div></td>
                <td className={td}><code className="text-xs text-white">{e.action}</code><div className="text-xs text-muted">{e.entity}{e.entity_id ? ` #${e.entity_id}` : ""}</div></td>
                <td className={td}>{e.vendor_id ? <Link href={`/businesses?status=all&q=${e.vendor_id}`} className="hover:underline">{e.business ?? `#${e.vendor_id}`}</Link> : <span className="text-muted">—</span>}</td>
                <td className={td}><Change before={e.before} after={e.after} /></td>
              </tr>
            ))}
          </Table>
        )}
        <Pager path="/audit" params={{ actor, ...(q ? { q } : {}) }} page={page} hasMore={hasMore} />
      </Card>
    </>
  );
}

function Change({ before, after }: { before: unknown; after: unknown }) {
  if (!before && !after) return <span className="text-muted">—</span>;
  const b = (before ?? {}) as Record<string, unknown>;
  const a = (after ?? {}) as Record<string, unknown>;
  const keys = [...new Set([...Object.keys(b), ...Object.keys(a)])].slice(0, 6);
  const show = (v: unknown) => (v === undefined ? "—" : typeof v === "string" ? v : JSON.stringify(v)).slice(0, 80);
  return (
    <ul className="space-y-0.5 text-xs">
      {keys.map((k) => (
        <li key={k}>
          <span className="text-muted">{k}: </span>
          {k in b ? <><span className="text-rose-200 line-through decoration-rose-300/50">{show(b[k])}</span> → </> : null}
          <span className="text-emerald-200">{show(a[k])}</span>
        </li>
      ))}
    </ul>
  );
}
