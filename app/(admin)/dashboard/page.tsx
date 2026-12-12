import { AttentionCard } from "@/components/overview/AttentionCard";
import { CategoryDonut } from "@/components/overview/CategoryDonut";
import { EventCalendar } from "@/components/overview/EventCalendar";
import { GlanceCard } from "@/components/overview/GlanceCard";
import { ValueChart } from "@/components/overview/ValueChart";
import { requireAdmin } from "@/lib/server/admin";
import {
  CATEGORY_WINDOWS,
  RANGES,
  bookingValueSeries,
  eventCalendar,
  glance,
  needsAttention,
  valueByCategory,
  type CategoryWindow,
  type Range,
} from "@/lib/server/overview";
import { todayIST } from "@/lib/format";

export const metadata = { title: "Overview" };

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  await requireAdmin();
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const range: Range = one("range") in RANGES ? (one("range") as Range) : "monthly";
  const win: CategoryWindow = one("cat") in CATEGORY_WINDOWS ? (one("cat") as CategoryWindow) : "30";
  const today = todayIST();
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(one("month")) ? one("month") : today.slice(0, 7);
  const denied = one("denied") === "1";

  const [series, monthly, cal, slices, g, attention] = await Promise.all([
    bookingValueSeries(range),
    range === "monthly" ? null : bookingValueSeries("monthly"),
    eventCalendar(month),
    valueByCategory(win),
    glance(),
    needsAttention(4),
  ]);

  // Keep the other cards' choices when one card changes its own param.
  const href = (patch: Record<string, string>) => {
    const q = new URLSearchParams({ range, cat: win, month, ...patch });
    if (q.get("range") === "monthly") q.delete("range");
    if (q.get("cat") === "30") q.delete("cat");
    if (q.get("month") === today.slice(0, 7)) q.delete("month");
    const s = q.toString();
    return s ? `/dashboard?${s}` : "/dashboard";
  };

  const m = (monthly ?? series).buckets;
  const thisMonth = m[m.length - 1]?.value ?? 0;
  const lastMonth = m[m.length - 2]?.value ?? 0;
  const monthChange = lastMonth > 0 ? ((thisMonth - lastMonth) / lastMonth) * 100 : null;

  const total = slices.reduce((a, s) => a + s.value, 0);
  const top = slices.filter((s) => s.name !== "Other").slice(0, 2);
  const insight = !total
    ? "No bookings in this period yet."
    : top.length === 1
      ? `All booking value in this period comes from ${top[0].name}.`
      : `Most booking value comes from ${top[0].name} and ${top[1].name} (${Math.round(((top[0].value + top[1].value) / total) * 100)}% together).`;

  return (
    <>
      {denied ? <p role="alert" className="mb-5 rounded-2xl bg-rose-500/15 px-4 py-3 text-sm text-rose-200">Your role doesn’t allow that page or action.</p> : null}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12 [&>*]:min-w-0">
        <div className="xl:col-span-8"><ValueChart series={series} range={range} hrefFor={(r) => href({ range: r })} /></div>
        <div className="xl:col-span-4"><EventCalendar data={cal} today={today} hrefFor={(mo) => href({ month: mo })} /></div>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2 xl:grid-cols-3 [&>*]:min-w-0">
        <GlanceCard g={g} monthValue={thisMonth} monthChange={monthChange} />
        <CategoryDonut
          slices={slices}
          windowLabel={CATEGORY_WINDOWS[win]}
          windows={(Object.keys(CATEGORY_WINDOWS) as CategoryWindow[]).map((w) => ({ label: CATEGORY_WINDOWS[w], href: href({ cat: w }), active: w === win }))}
          insight={insight}
        />
        <div className="lg:col-span-2 xl:col-span-1"><AttentionCard items={attention} live={g.live} businesses={g.businesses} today={today} /></div>
      </div>
    </>
  );
}
