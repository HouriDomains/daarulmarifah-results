import { getSession } from "@/lib/auth";
import { bridgeConfigured, readPortal, readSheet } from "@/lib/bridge";
import { collectTokens, tokensToCsv } from "@/lib/tokens";

export const dynamic = "force-dynamic";

/** Admin-only download of every student result token as CSV. */
export async function GET() {
  const session = await getSession();
  if (!session || session.role !== "admin") {
    return new Response("Forbidden", { status: 403 });
  }
  if (!bridgeConfigured()) {
    return new Response("The portal storage is not connected.", { status: 503 });
  }

  try {
    const portal = await readPortal(true);
    const tabs = portal.tabs.length > 0 ? portal.tabs : [portal.tab];
    const sheets: { tab: string; name: string; values: string[][] }[] = [];
    for (const tab of tabs) {
      const values = tab === portal.tab ? portal.sheet : (await readSheet(tab, true)).values;
      const name = portal.config?.sessions.find((s) => s.tab === tab)?.name ?? tab;
      sheets.push({ tab, name, values });
    }
    const csv = tokensToCsv(collectTokens(sheets));
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="result-tokens.csv"',
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return new Response("The portal storage did not answer.", { status: 500 });
  }
}
