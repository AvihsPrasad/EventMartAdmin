import { Badge, Card, PageHeader, Table, row, td, th } from "@/components/ui";
import { requireAdmin } from "@/lib/server/admin";
import { sql } from "@/lib/server/db";
import { AdminRowActions, CreateAdmin } from "./AdminForms";

export const metadata = { title: "Admins" };

type AdminRow = { id: string; name: string; email: string; role: string; status: string; tfa: boolean; must_change: boolean; created: string; last_seen: string | null };

export default async function AdminsPage() {
  const me = await requireAdmin({ role: "super_admin" });
  const list = (await sql`
    SELECT u.id, u.name, u.email, u.role, u.status, coalesce(u."twoFactorEnabled", false) AS tfa, u."mustChangePassword" AS must_change,
           to_char(u."createdAt", 'DD Mon YYYY') AS created,
           (SELECT to_char(max(s."updatedAt") AT TIME ZONE 'Asia/Kolkata', 'DD Mon, HH24:MI') FROM admin_sessions s WHERE s."userId" = u.id) AS last_seen
    FROM admin_users u ORDER BY u.status, u."createdAt"`) as AdminRow[];

  return (
    <>
      <PageHeader title="Admins" subtitle="Super admins only. Every change asks for your password and is logged.">
        <CreateAdmin />
      </PageHeader>
      <Card>
        <Table head={<tr><th className={th}>Admin</th><th className={th}>Role</th><th className={th}>Security</th><th className={th}>Last active</th><th className={th}>Status</th><th className={`${th} text-right`}>Actions</th></tr>}>
          {list.map((a) => (
            <tr key={a.id} className={`${row} align-top`}>
              <td className={td}><div className="text-white">{a.name}{a.id === me.id ? <span className="ml-1.5 text-xs text-muted">(you)</span> : null}</div><div className="text-xs text-muted">{a.email} · since {a.created}</div></td>
              <td className={`${td} capitalize`}>{a.role.replace("_", " ")}</td>
              <td className={td}>
                <div className="flex flex-wrap gap-1.5">
                  <Badge tone={a.tfa ? "green" : "amber"}>{a.tfa ? "2-step on" : "2-step not set up"}</Badge>
                  {a.must_change ? <Badge tone="amber">Temp password</Badge> : null}
                </div>
              </td>
              <td className={`${td} whitespace-nowrap`}>{a.last_seen ?? <span className="text-muted">Not signed in</span>}</td>
              <td className={td}><Badge tone={a.status === "active" ? "green" : "gray"}>{a.status === "active" ? "Active" : "Disabled"}</Badge></td>
              <td className={`${td} text-right`}>{a.id === me.id ? <span className="text-xs text-muted">—</span> : <AdminRowActions id={a.id} name={a.name} role={a.role} status={a.status} />}</td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  );
}
