import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { bridgeConfigured, readPortal, readSheet } from "@/lib/bridge";
import {
  TERMS,
  mergeSheetSubjects,
  normalizeName,
  termRank,
  type ClassDef,
  type PortalConfig,
} from "@/lib/portal";
import { buildLayout } from "@/lib/sheet-layout";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Teacher dashboard — Darul Ma'rifah Academy",
  robots: { index: false, follow: false },
};

const ERRORS: Record<string, string> = {
  storage: "The portal storage did not answer. Try again. · لم يستجب مخزن البوابة، حاول مرة أخرى.",
  account: "This teacher account was not found. Ask the admin. · لم يعد حساب المعلم موجوداً، راجع الإدارة.",
};

function Shell({ name, isAdmin, children }: { name: string; isAdmin: boolean; children: React.ReactNode }) {
  return (
    <main className="portal">
      <header className="portal-head">
        <div>
          <p className="portal-kicker">Darul Ma&apos;rifah Academy</p>
          <h1>Teacher dashboard · لوحة المعلم</h1>
          <p className="portal-who">
            {name} ·{" "}
            {new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric" })}
          </p>
        </div>
        <nav className="portal-nav">
          <Link className="nav-pill" href="/teacher">
            Enter results · إدخال النتائج
          </Link>
          <Link className="nav-pill" href="/teacher/status">
            Entry status · حالة الإدخال
          </Link>
          <Link className="nav-pill" href="/broadsheet">
            Broadsheet · كشف الصف
          </Link>
          {isAdmin && (
            <Link className="nav-pill" href="/admin">
              Admin panel · لوحة الإدارة
            </Link>
          )}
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

type TermRow = {
  classKey: string;
  className: string;
  term: string;
  students: number;
  complete: number;
  need: number;
};

type SessionView = {
  tab: string;
  current: boolean;
  activeTerm: string;
  terms: string[];
  rows: TermRow[];
};

/** Terms found in the sheet for this session, oldest first. */
function termsForSession(config: PortalConfig, tab: string, sheet: string[][]): { terms: string[]; activeTerm: string } {
  const layout = buildLayout(sheet[0] ?? []);
  const termIndex = layout.meta.term;
  const tokenIndex = layout.meta.token;
  const sessionDef = config.sessions.find((s) => s.tab === tab);
  const sessionTerm = sessionDef?.activeTerm ?? TERMS[0];

  const found = new Set<string>();
  if (termIndex !== undefined) {
    for (const row of sheet.slice(1)) {
      if (tokenIndex !== undefined && String(row[tokenIndex] ?? "").trim() === "") continue;
      const term = String(row[termIndex] ?? "").trim();
      if (term) found.add(term);
    }
  }
  if (found.size === 0) found.add(sessionTerm);
  const terms = [...found].sort((a, b) => termRank(a) - termRank(b));
  const activeTerm =
    terms.find((t) => t.toLowerCase() === sessionTerm.trim().toLowerCase()) ?? terms[0];
  return { terms, activeTerm };
}

/** Rows of each class and term, plus how many students still miss at least one offered subject. */
function countsFor(
  sheet: string[][],
  config: PortalConfig,
  classes: ClassDef[],
  terms: string[]
): TermRow[] {
  const layout = buildLayout(sheet[0] ?? []);
  const classIndex = layout.meta.className;
  const nameIndex = layout.meta.name;
  const termIndex = layout.meta.term;
  const tokenIndex = layout.meta.token;

  const rows: TermRow[] = [];
  for (const cls of classes) {
    const visible = new Set(cls.subjects);
    const slots = layout.subjects.filter(
      (s) => visible.has(s.key) && (s.ca !== undefined || s.exam !== undefined)
    );
    for (const term of terms) {
      let students = 0;
      let need = 0;
      if (classIndex !== undefined) {
        for (const row of sheet.slice(1)) {
          if (normalizeName(row[classIndex] ?? "") !== cls.key) continue;
          if (tokenIndex !== undefined && String(row[tokenIndex] ?? "").trim() === "") continue;
          const rowTerm = termIndex === undefined ? "" : String(row[termIndex] ?? "").trim();
          if (rowTerm.toLowerCase() !== term.toLowerCase()) continue;
          const name = nameIndex === undefined ? "" : String(row[nameIndex] ?? "").trim();
          if (!name) continue;
          students += 1;
          const missing = slots.some((slot) => {
            const emptyCa =
              slot.ca === undefined || String(row[slot.ca] ?? "").trim() === "";
            const emptyExam =
              slot.exam === undefined || String(row[slot.exam] ?? "").trim() === "";
            return emptyCa && emptyExam;
          });
          if (missing && slots.length > 0) need += 1;
        }
      }
      rows.push({
        classKey: cls.key,
        className: cls.name,
        term,
        students,
        complete: students - need,
        need,
      });
    }
  }
  return rows;
}

function teacherHref(sheet: string, classKey: string, term: string): string {
  const query = new URLSearchParams({ sheet, class: classKey, term });
  return `/teacher?${query.toString()}`;
}

export default async function TeacherDashboardPage() {
  const session = await requireStaff();
  const isAdmin = session.role === "admin";
  const displayName = isAdmin ? "Administrator · المدير" : session.name;

  if (!bridgeConfigured()) {
    return (
      <Shell name={displayName} isAdmin={isAdmin}>
        <section className="panel">
          <div className="error" role="alert">
            {ERRORS.storage}
          </div>
        </section>
      </Shell>
    );
  }

  let config: PortalConfig | null = null;
  let views: SessionView[] = [];
  try {
    const portal = await readPortal(true);
    config = portal.config;
    const teacher = isAdmin ? null : config?.teachers.find((t) => t.id === session.id);
    if (!config || (!isAdmin && !teacher)) {
      return (
        <Shell name={displayName} isAdmin={isAdmin}>
          <section className="panel">
            <div className="error" role="alert">
              {ERRORS.account}
            </div>
          </section>
        </Shell>
      );
    }

    const allowedKeys = isAdmin ? config.classes.map((c) => c.key) : teacher!.classes;
    const classes = config.classes.filter((c) => allowedKeys.includes(c.key));
    if (classes.length === 0) {
      return (
        <Shell name={displayName} isAdmin={isAdmin}>
          <section className="panel">
            <p className="p-sub">
              No class is assigned to your account yet. Ask the admin.
              <span className="ar inline-ar2" dir="rtl">
                لم يتم تعيين أي صف لحسابك بعد، راجع الإدارة.
              </span>
            </p>
          </section>
        </Shell>
      );
    }

    const tabs = portal.tabs.length > 0 ? portal.tabs : [portal.tab];
    const sheets = new Map<string, string[][]>();
    for (const tab of tabs) {
      const values = tab === portal.tab ? portal.sheet : (await readSheet(tab, true)).values;
      sheets.set(tab, values);
      mergeSheetSubjects(config, values);
    }

    views = tabs.map((tab) => {
      const sheet = sheets.get(tab) ?? [];
      const { terms, activeTerm } = termsForSession(config!, tab, sheet);
      return {
        tab,
        current: tab === portal.tab,
        activeTerm,
        terms,
        rows: countsFor(sheet, config!, classes, terms),
      };
    });
  } catch {
    return (
      <Shell name={displayName} isAdmin={isAdmin}>
        <section className="panel">
          <div className="error" role="alert">
            {ERRORS.storage}
          </div>
        </section>
      </Shell>
    );
  }

  return (
    <Shell name={displayName} isAdmin={isAdmin}>
      <section className="panel">
        <p className="p-sub">
          Your classes and terms. <strong>Need marks</strong> counts students with at least one
          offered subject that has no CA and no exam yet.
          <span className="ar inline-ar2" dir="rtl">
            صفوفك وفتراتك. عدد الطلاب الذين يحتاجون علامات هم الطلاب الذين لم تُدخل علامة في مادة واحدة على الأقل.
          </span>
        </p>
      </section>

      {views.map((view) => (
        <section className="panel" key={view.tab}>
          <h2>
            Session · الفصل الدراسي: {view.tab}
            {view.current ? (
              <span className="muted"> · current session · الفصل الحالي</span>
            ) : null}
          </h2>
          <p className="p-sub portal-gap">
            Active term: <strong>{view.activeTerm}</strong>
            <span className="ar inline-ar2" dir="rtl">
              الفترة النشطة: {view.activeTerm}
            </span>
          </p>

          {view.rows.length === 0 ? (
            <p className="p-sub">
              No class rows in this sheet yet.
              <span className="ar inline-ar2" dir="rtl">
                لا توجد صفوف في هذه الورقة بعد.
              </span>
            </p>
          ) : (
            <div className="table-wrap">
              <table className="p-table">
                <thead>
                  <tr>
                    <th>Class · الصف</th>
                    <th>Term · الفترة</th>
                    <th className="num">Students · الطلاب</th>
                    <th className="num">Complete · مكتملة</th>
                    <th className="num">Need marks · تحتاج علامات</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {view.rows.map((row) => (
                    <tr
                      key={`${row.classKey}-${row.term}`}
                      style={row.need > 0 ? undefined : { color: "var(--ink-soft)" }}
                    >
                      <td>{row.className}</td>
                      <td>
                        {row.term}
                        {row.term.trim().toLowerCase() === view.activeTerm.trim().toLowerCase() ? (
                          <span className="muted"> · active</span>
                        ) : null}
                      </td>
                      <td className="num">{row.students}</td>
                      <td className="num">{row.complete}</td>
                      <td className="num">
                        {row.need > 0 ? (
                          <strong style={{ color: "var(--danger)" }}>{row.need}</strong>
                        ) : (
                          <span style={{ color: "#1d5b3e" }}>0</span>
                        )}
                      </td>
                      <td className="num">
                        <Link
                          className="btn btn-ghost btn-sm"
                          href={teacherHref(view.tab, row.classKey, row.term)}
                        >
                          Enter · إدخال
                        </Link>{" "}
                        <Link
                          className="btn btn-ghost btn-sm"
                          href={`/broadsheet?${new URLSearchParams({ sheet: view.tab, class: row.classKey, term: row.term }).toString()}`}
                        >
                          Broadsheet · كشف الصف
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ))}
    </Shell>
  );
}
