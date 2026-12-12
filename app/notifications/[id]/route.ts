import { NextResponse } from "next/server";
import { getAdmin } from "@/lib/server/admin";
import { openNotification } from "@/lib/server/inbox";

/** Opening a notification: mark it read, then go where it points. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await getAdmin();
  if (!admin) return NextResponse.redirect(new URL("/sign-in", req.url));
  const link = await openNotification(admin.id, (await params).id);
  return NextResponse.redirect(new URL(link && link.startsWith("/") && !link.startsWith("//") ? link : "/dashboard", req.url));
}
