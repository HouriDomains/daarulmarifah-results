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
  title: "Result entry status — Darul Ma'rifah Academy",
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
          <h1>Result entry status · حالة إدخال النتائج</h1>
          <p className="portal-who">
            {name} ·{" "}
            {new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric" })}
          </p>
        </div>
        <nav className="portal-nav">
          <Link className="nav-pill" href="/teacher">
            Enter results · إدخال النتائج
          </Link>
          <Link className="nav-pill" href="/teacher/dashboard">
            Dashboard · لوحة المعلم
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

type MissingStudent = {
  row: number;
  name: string;
  admissionNo: string;
  emptySubjects: number;
  totalSubjects: number;
};

type Group = {
  classKey: string;
  className: string;
  term: string;
  students: number;
  missing: MissingStudent[];
};

type SessionView = {
  tab: string;
  current: boolean;
  groups: Group[];
  missingCount: number;
};

/** Terms found in the sheet for this session, oldest first. */
function termsForSession(config: PortalConfig, tab: string, sheet: string[][]): string[] {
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
  return [...found].sort((a, b) => termRank(a) - termRank(b));
}

/** For each class and term: students who still miss at least one offered subject. */
function groupsFor(sheet: string[][], classes: ClassDef[], terms: string[]): Group[] {
  const layout = buildLayout(sheet[0] ?? []);
  const classIndex = layout.meta.className;
  const nameIndex = layout.meta.name;
  const admissionIndex = layout.meta.admissionNo;
  const termIndex = layout.meta.term;
  const tokenIndex = layout.meta.token;

  const groups: Group[] = [];
  for (const cls of classes) {
    const visible = new Set(cls.subjects);
    const slots = layout.subjects.filter(
      (s) => visible.has(s.key) && (s.ca !== undefined || s.exam !== undefined)
    );
    for (const term of terms) {
      const group: Group = {
        classKey: cls.key,
        className: cls.name,
        term,
        students: 0,
        missing: [],
      };
      if (classIndex !== undefined) {
        sheet.slice(1).forEach((row, index) => {
          if (normalizeName(row[classIndex] ?? "") !== cls.key) return;
          if (tokenIndex !== undefined && String(row[tokenIndex] ?? "").trim() === "") return;
          const rowTerm = termIndex === undefined ? "" : String(row[termIndex] ?? "").trim();
          if (rowTerm.toLowerCase() !== term.toLowerCase()) return;
          const name = nameIndex === undefined ? "" : String(row[nameIndex] ?? "").trim();
          if (!name) return;
          group.students += 1;
          const emptySubjects = slots.filter((slot) => {
            const emptyCa =
              slot.ca === undefined || String(row[slot.ca] ?? "").trim() === "";
            const emptyExam =
              slot.exam === undefined || String(row[slot.exam] ?? "").trim() === "";
            return emptyCa && emptyExam;
          }).length;
          if (slots.length > 0 && emptySubjects > 0) {
            group.missing.push({
              row: index + 2,
              name,
              admissionNo:
                admissionIndex === undefined ? "" : String(row[admissionIndex] ?? "").trim(),
              emptySubjects,
              totalSubjects: slots.length,
            });
          }
        });
      }
      groups.push(group);
    }
  }
  return groups;
}

function fixHref(sheet: string, classKey: string, term: string, row: number): string {
  const query = new URLSearchParams({
    sheet,
    class: classKey,
    term,
    student: String(row),
  });
  return `/teacher?${query.toString()}`;
}

export default async function StatusPage() {
  const session = await requireStaff();
  const isAdmin = session.role === "admin";
  const displayName = isAdmin ? "Administrator · المدير" : session.name;

  const errorView = (message: string) => (
    <Shell name={displayName} isAdmin={isAdmin}>
      <section className="panel">
        <div className="error" role="alert">
          {message}
        </div>
      </section>
    </Shell>
  );

  if (!bridgeConfigured()) return errorView(ERRORS.storage);

  let views: SessionView[] = [];
  try {
    const portal = await readPortal(true);
    const config = portal.config;
    const teacher = isAdmin ? null : config?.teachers.find((t) => t.id === session.id);
    if (!config || (!isAdmin && !teacher)) return errorView(ERRORS.account);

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
      const terms = termsForSession(config, tab, sheet);
      const groups = groupsFor(sheet, classes, terms);
      return {
        tab,
        current: tab === portal.tab,
        groups,
        missingCount: groups.reduce((sum, group) => sum + group.missing.length, 0),
      };
    });
  } catch {
    return errorView(ERRORS.storage);
  }

  const totalMissing = views.reduce((sum, view) => sum + view.missingCount, 0);

  return (
    <Shell name={displayName} isAdmin={isAdmin}>
      <section className="panel">
        <p className="p-sub portal-gap">
          <strong>{totalMissing}</strong>{" "}
          {totalMissing === 1 ? "student still needs marks" : "students still need marks"} across
          all classes and terms. A subject is empty when it has no CA and no exam.
          <span className="ar inline-ar2" dir="rtl">
            عدد الطلاب الذين ما زالوا يحتاجون علامات في جميع الصفوف والفترات: {totalMissing}. المادة فارغة إذا لم يكن فيها أعمال سنة ولا امتحان.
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
            Students who need marks: <strong>{view.missingCount}</strong>
            <span className="ar inline-ar2" dir="rtl">
              الطلاب الذين يحتاجون علامات: {view.missingCount}
            </span>
          </p>

          {view.groups.map((group) => (
            <div className="class-card" key={`${group.classKey}-${group.term}`}>
              <div className="class-head">
                <h3>
                  {group.className} · {group.term}
                </h3>
                <span className="muted">
                  {group.missing.length} of {group.students} still need marks ·{" "}
                  {group.missing.length} من {group.students} يحتاجون علامات
                </span>
              </div>

              {group.students === 0 ? (
                <p className="p-sub">
                  No students for this class and term in this session sheet.
                  <span className="ar inline-ar2" dir="rtl">
                    لا يوجد طلاب لهذا الصف وهذه الفترة في هذه الورقة.
                  </span>
                </p>
              ) : group.missing.length === 0 ? (
                <p className="p-sub">
                  All marks are complete.
                  <span className="ar inline-ar2" dir="rtl">
                    جميع العلامات مكتملة.
                  </span>
                </p>
              ) : (
                <div className="table-wrap">
                  <table className="p-table">
                    <thead>
                      <tr>
                        <th>Student · الطالب</th>
                        <th>Admission no. · رقم القيد</th>
                        <th className="num">Empty subjects · مواد فارغة</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {group.missing.map((item) => (
                        <tr key={item.row}>
                          <td>{item.name}</td>
                          <td>{item.admissionNo || "—"}</td>
                          <td className="num">
                            <strong style={{ color: "var(--danger)" }}>
                              {item.emptySubjects}
                            </strong>{" "}
                            <span className="muted">of {item.totalSubjects}</span>
                          </td>
                          <td className="num">
                            <Link
                              className="btn btn-ghost btn-sm"
                              href={fixHref(view.tab, group.classKey, group.term, item.row)}
                            >
                              Fix · إصلاح
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))}
        </section>
      ))}
    </Shell>
  );
}
