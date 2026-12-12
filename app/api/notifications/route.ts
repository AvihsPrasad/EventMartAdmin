import { getAdmin } from "@/lib/server/admin";
import { inbox, markAllRead } from "@/lib/server/inbox";

export const dynamic = "force-dynamic";

/** GET: the signed-in admin's bell (latest 30 + unread count). */
export async function GET() {
  const admin = await getAdmin();
  if (!admin) return Response.json({ error: "Signed out" }, { status: 401 });
  return Response.json(await inbox(admin.id), { headers: { "Cache-Control": "no-store" } });
}

/** POST { action: "read_all" } */
export async function POST(req: Request) {
  const admin = await getAdmin();
  if (!admin) return Response.json({ error: "Signed out" }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { action?: string } | null;
  if (body?.action !== "read_all") return Response.json({ error: "Unsupported" }, { status: 400 });
  await markAllRead(admin.id);
  return Response.json({ ok: true });
}
