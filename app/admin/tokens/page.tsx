import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { bridgeConfigured, readPortal, readSheet } from "@/lib/bridge";
import { collectTokens, type TokenRow } from "@/lib/tokens";
import PrintTokensButton from "./print-button";
import "./tokens.css";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Result tokens — Darul Ma'rifah Academy",
  robots: { index: false, follow: false },
};

const ERRORS: Record<string, string> = {
  storage: "The portal storage did not answer. Try again. · لم يستجب مخزن البوابة، حاول مرة أخرى.",
};

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="portal">
      <header className="portal-head">
        <div>
          <p className="portal-kicker">Darul Ma&apos;rifah Academy</p>
          <h1>Result tokens · رموز النتائج</h1>
        </div>
        <nav className="portal-nav">
          <Link className="nav-pill" href="/admin">
            Admin panel · لوحة الإدارة
          </Link>
          <form method="post" action="/api/logout">
            <button className="nav-pill nav-out" type="submit">
              Log out · خروج
            </button>
          </form>
        </nav>
      </header>
      {children}
    </main>
  );
}

export default async function TokensPage() {
  await requireAdmin();

  const messageView = (message: string) => (
    <Shell>
      <section className="panel">
        <div className="error" role="alert">
          {message}
        </div>
      </section>
    </Shell>
  );

  if (!bridgeConfigured()) return messageView(ERRORS.storage);

  let rows: TokenRow[] = [];
  let sessionCount = 0;
  try {
    const portal = await readPortal(true);
    const tabs = portal.tabs.length > 0 ? portal.tabs : [portal.tab];
    const sheets: { tab: string; name: string; values: string[][] }[] = [];
    for (const tab of tabs) {
      const values = tab === portal.tab ? portal.sheet : (await readSheet(tab, true)).values;
      const name = portal.config?.sessions.find((s) => s.tab === tab)?.name ?? tab;
      sheets.push({ tab, name, values });
    }
    rows = collectTokens(sheets);
    sessionCount = new Set(rows.map((row) => row.tab)).size;
  } catch {
    return messageView(ERRORS.storage);
  }

  const groups: { tab: string; session: string; rows: TokenRow[] }[] = [];
  for (const row of rows) {
    const last = groups[groups.length - 1];
    if (last && last.tab === row.tab) last.rows.push(row);
    else groups.push({ tab: row.tab, session: row.session, rows: [row] });
  }

  return (
    <main className="page tokens-page">
      <header className="portal-head no-print">
        <div>
          <p className="portal-kicker">Darul Ma&apos;rifah Academy</p>
          <h1>Result tokens · رموز النتائج</h1>
          <p className="portal-who">
            {rows.length} {rows.length === 1 ? "student token" : "student tokens"} across{" "}
            {sessionCount} {sessionCount === 1 ? "session" : "sessions"} · {rows.length} رمز نتيجة
          </p>
        </div>
        <nav className="portal-nav">
          <Link className="nav-pill" href="/admin">
            Admin panel · لوحة الإدارة
          </Link>
          <form method="post" action="/api/logout">
            <button className="nav-pill nav-out" type="submit">
              Log out · خروج
            </button>
          </form>
        </nav>
      </header>

      <div className="tokens-actions">
        <Link className="btn btn-ghost" href="/admin">
          ← Admin panel · لوحة الإدارة
        </Link>
        <PrintTokensButton title="Result tokens - Darul Ma'rifah Academy" />
        <a className="btn btn-primary" href="/admin/tokens/csv" download>
          Download CSV · تحميل CSV
        </a>
      </div>

      <div className="tokens-print-head">
        <h2>DARU&apos;L-MA&apos;RIFAH ACADEMY — Result tokens · رموز النتائج</h2>
        <p>
          {rows.length} {rows.length === 1 ? "token" : "tokens"} · Printed{" "}
          {new Date().toLocaleDateString("en-GB", {
            day: "2-digit",
            month: "long",
            year: "numeric",
          })}
        </p>
      </div>

      <section className="panel no-print">
        <p className="p-sub">
          Every student result token in the workbook, one row per student for each session. Give
          each student their token; they enter it at <strong>/result</strong> to open their result
          slip. Use <strong>Download CSV</strong> to open the list in Excel, or{" "}
          <strong>Print list</strong> for a paper copy. A student who has several terms in one
          session is listed once.
          <span className="ar inline-ar2" dir="rtl">
            جميع رموز نتائج الطلاب في المصنف، سطر واحد لكل طالب في كل فصل دراسي. أعطِ كل طالب رمزه
            ليدخله في صفحة النتيجة. استخدم تحميل CSV لفتح القائمة في إكسل، أو طباعة القائمة لنسخة
            ورقية.
          </span>
        </p>
      </section>

      {groups.length === 0 ? (
        <section className="panel">
          <p className="p-sub">
            No student tokens were found in the session sheets yet.
            <span className="ar inline-ar2" dir="rtl">
              لم يتم العثور على رموز نتائج في أوراق الفصول الدراسية بعد.
            </span>
          </p>
        </section>
      ) : (
        groups.map((group) => (
          <section className="panel tokens-sheet" key={group.tab}>
            <h2>
              {group.session}
              <span className="muted">
                {" "}
                · {group.rows.length} {group.rows.length === 1 ? "token" : "tokens"} ·{" "}
                {group.rows.length} رمز
              </span>
            </h2>
            <table className="tokens-table">
              <thead>
                <tr>
                  <th>Token · الرمز</th>
                  <th>Student · الطالب</th>
                  <th>Admission no. · رقم القيد</th>
                  <th>Class · الصف</th>
                </tr>
              </thead>
              <tbody>
                {group.rows.map((row) => (
                  <tr key={`${row.tab}-${row.token}`}>
                    <td className="tk-token">{row.token}</td>
                    <td className="tk-name">{row.name || "—"}</td>
                    <td>{row.admissionNo || "—"}</td>
                    <td>{row.className || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ))
      )}
    </main>
  );
}
