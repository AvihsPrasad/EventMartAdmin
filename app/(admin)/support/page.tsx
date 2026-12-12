import Link from "next/link";
import { Badge, Card, EmptyState, PageHeader, Pager, SearchBox, Segmented } from "@/components/ui";
import { canWrite, requireAdmin } from "@/lib/server/admin";
import { sql } from "@/lib/server/db";
import { likeOf, PAGE_SIZE, pageOf, param } from "@/lib/server/params";
import { SupportActions } from "./SupportActions";

export const metadata = { title: "Support" };

const TOPIC: Record<string, string> = {
  account: "Account / sign-in",
  listing: "Listing & review",
  bookings: "Orders & bookings",
  payments: "Payments & payouts",
  technical: "Not working",
  other: "Other",
};
const VIEWS = ["open", "resolved", "all"] as const;
type View = (typeof VIEWS)[number];

type Req = {
  id: string;
  vendor_id: number | null;
  business: string | null;
  sender: string;
  email: string | null;
  topic: string;
  subject: string;
  message: string;
  status: "open" | "resolved";
  sent: string;
  reply: string | null;
  replied: string | null;
  replier: string | null;
  resolved: string | null;
};

/** Messages vendors sent from the portal's Help page. Reply (to that person's bell) and mark resolved. */
export default async function SupportPage({ searchParams }: PageProps<"/support">) {
  const admin = await requireAdmin();
  const sp = await searchParams;
  const view: View = VIEWS.includes(param(sp, "status") as View) ? (param(sp, "status") as View) : "open";
  const q = param(sp, "q");
  const like = likeOf(q);
  const page = pageOf(sp);

  const [counts] = (await sql`SELECT count(*) FILTER (WHERE status = 'open')::int AS open, count(*) FILTER (WHERE status = 'resolved')::int AS resolved, count(*)::int AS all FROM support_requests`) as Record<View, number>[];
  const list = (await sql`
    SELECT r.id::text, r.vendor_id, trim(v.brandname) AS business,
           coalesce(nullif(trim(concat_ws(' ', u.firstname, u.lastname)), ''), 'Vendor') AS sender, u.email,
           r.topic, r.subject, r.message, r.status, r.reply,
           to_char(r.created_at AT TIME ZONE 'Asia/Kolkata', 'DD Mon YYYY, HH12:MI am') AS sent,
           to_char(r.replied_at AT TIME ZONE 'Asia/Kolkata', 'DD Mon YYYY, HH12:MI am') AS replied,
           a.name AS replier,
           to_char(r.resolved_at AT TIME ZONE 'Asia/Kolkata', 'DD Mon YYYY') AS resolved
    FROM support_requests r
    JOIN vendor_users u ON u.id = r.vendor_user_id
    LEFT JOIN vendors v ON v.v_id = r.vendor_id
    LEFT JOIN admin_users a ON a.id = r.replied_by
    WHERE (${view} = 'all' OR r.status = ${view})
      AND (${q} = '' OR r.subject ILIKE ${like} OR r.message ILIKE ${like} OR v.brandname ILIKE ${like} OR u.email ILIKE ${like} OR r.id::text = ${q})
    ORDER BY CASE WHEN r.status = 'open' THEN r.created_at END ASC NULLS LAST, r.created_at DESC
    LIMIT ${PAGE_SIZE + 1} OFFSET ${(page - 1) * PAGE_SIZE}`) as Req[];
  const hasMore = list.length > PAGE_SIZE;
  const keep = (v: View) => `/support?${new URLSearchParams({ status: v, ...(q ? { q } : {}) })}`;

  return (
    <>
      <PageHeader title="Support" subtitle="Messages vendors sent from Help in their portal. Open ones are oldest first.">
        <SearchBox value={q} placeholder="Subject, business, email or #id" keep={{ status: view }} />
      </PageHeader>
      <div className="mb-5">
        <Segmented
          label="Status"
          items={[
            { href: keep("open"), label: "Open", active: view === "open", count: counts.open },
            { href: keep("resolved"), label: "Resolved", active: view === "resolved", count: counts.resolved },
            { href: keep("all"), label: "All", active: view === "all", count: counts.all },
          ]}
        />
      </div>

      {list.length === 0 ? (
        <Card>
          <EmptyState title={q ? "No matches" : view === "open" ? "No open messages" : "Nothing here yet"} body={view === "open" && !q ? "You're all caught up." : undefined} />
        </Card>
      ) : (
        <ul className="space-y-4">
          {list.slice(0, PAGE_SIZE).map((r) => (
            <li key={r.id} id={`req-${r.id}`} className="card scroll-mt-24 p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-medium text-white">{r.subject}</h2>
                    <Badge tone={r.status === "open" ? "amber" : "green"}>{r.status === "open" ? "Open" : `Resolved${r.resolved ? ` · ${r.resolved}` : ""}`}</Badge>
                    <Badge tone="gray">{TOPIC[r.topic] ?? r.topic}</Badge>
                  </div>
                  <p className="mt-1 text-sm text-muted">
                    #{r.id} · {r.sent} · {r.sender}
                    {r.email ? <> · <a href={`mailto:${r.email}`} className="hover:text-white hover:underline">{r.email}</a></> : null}
                    {r.business ? (
                      <> · <Link href={`/businesses?status=all&q=${r.vendor_id}`} className="text-brand-secondary hover:underline">{r.business}</Link></>
                    ) : null}
                  </p>
                </div>
              </div>
              <p className="mt-4 whitespace-pre-wrap rounded-2xl bg-white/[0.03] px-4 py-3 text-sm leading-relaxed text-fg">{r.message}</p>
              {r.reply ? (
                <div className="mt-3 rounded-2xl border border-line px-4 py-3">
                  <p className="text-xs text-muted">Reply{r.replier ? ` by ${r.replier}` : ""}{r.replied ? ` · ${r.replied}` : ""}</p>
                  <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-fg">{r.reply}</p>
                </div>
              ) : null}
              {canWrite(admin.role) ? <SupportActions id={Number(r.id)} status={r.status} hasReply={!!r.reply} /> : null}
            </li>
          ))}
        </ul>
      )}
      <Pager path="/support" params={{ status: view, ...(q ? { q } : {}) }} page={page} hasMore={hasMore} />
    </>
  );
}
