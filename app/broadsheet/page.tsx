import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { buildBroadsheet } from "@/lib/broadsheet";
import { bridgeConfigured, readPortal } from "@/lib/bridge";
import {
  TERMS,
  mergeSheetSubjects,
  normalizeName,
  subjectArabic,
  termRank,
  visibleKeysForClass,
  type ClassDef,
  type PortalConfig,
} from "@/lib/portal";
import { buildLayout } from "@/lib/sheet-layout";
import BroadsheetPrintControls from "./print-controls";
import "./broadsheet.css";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Broadsheet — Darul Ma'rifah Academy",
  robots: { index: false, follow: false },
};

const ERRORS: Record<string, string> = {
  storage: "The portal storage did not answer. Try again. · لم يستجب مخزن البوابة، حاول مرة أخرى.",
  account: "This teacher account was not found. Ask the admin. · لم يعد حساب المعلم موجوداً، راجع الإدارة.",
};

function Shell({
  name,
  isAdmin,
  children,
}: {
  name: string;
  isAdmin: boolean;
  children: React.ReactNode;
}) {
  return (
    <main className="portal">
      <header className="portal-head">
        <div>
          <p className="portal-kicker">Darul Ma&apos;rifah Academy</p>
          <h1>Broadsheet · كشف نتائج الصف</h1>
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
          <Link className="nav-pill" href="/teacher/status">
            Entry status · حالة الإدخال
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

/** Terms found in the sheet for this class, oldest first. */
function termsForClass(sheet: string[][], cls: ClassDef, fallback: string): string[] {
  const layout = buildLayout(sheet[0] ?? []);
  const classIndex = layout.meta.className;
  const termIndex = layout.meta.term;
  const tokenIndex = layout.meta.token;
  const found = new Set<string>();

  if (termIndex !== undefined && classIndex !== undefined) {
    for (const row of sheet.slice(1)) {
      if (tokenIndex !== undefined && String(row[tokenIndex] ?? "").trim() === "") continue;
      const rowClass = normalizeName(row[classIndex] ?? "");
      if (rowClass !== cls.key && rowClass !== normalizeName(cls.name)) continue;
      const term = String(row[termIndex] ?? "").trim();
      if (term) found.add(term);
    }
  }
  if (found.size === 0 && termIndex !== undefined) {
    for (const row of sheet.slice(1)) {
      if (tokenIndex !== undefined && String(row[tokenIndex] ?? "").trim() === "") continue;
      const term = String(row[termIndex] ?? "").trim();
      if (term) found.add(term);
    }
  }
  if (found.size === 0) found.add(fallback);
  return [...found].sort((a, b) => termRank(a) - termRank(b));
}

export default async function BroadsheetPage({
  searchParams,
}: {
  searchParams: Promise<{ sheet?: string; class?: string; term?: string }>;
}) {
  const session = await requireStaff();
  const isAdmin = session.role === "admin";
  const displayName = isAdmin ? "Administrator · المدير" : session.name;
  const params = await searchParams;

  const messageView = (message: string) => (
    <Shell name={displayName} isAdmin={isAdmin}>
      <section className="panel">
        <div className="error" role="alert">
          {message}
        </div>
      </section>
    </Shell>
  );

  if (!bridgeConfigured()) return messageView(ERRORS.storage);

  let config: PortalConfig | null = null;
  let tabs: string[] = [];
  let allowedClasses: ClassDef[] = [];
  try {
    const portal = await readPortal(true);
    config = portal.config;
    const teacher = isAdmin ? null : config?.teachers.find((t) => t.id === session.id);
    if (!config || (!isAdmin && !teacher)) return messageView(ERRORS.account);

    const allowedKeys = isAdmin ? config.classes.map((c) => c.key) : teacher!.classes;
    allowedClasses = config.classes.filter((c) => allowedKeys.includes(c.key));
    if (allowedClasses.length === 0) {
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
    tabs = portal.tabs.length > 0 ? portal.tabs : [portal.tab];
  } catch {
    return messageView(ERRORS.storage);
  }

  const cfg = config!;
  const currentTab = cfg.settings.sheet ?? tabs[0];
  const tab = params.sheet && tabs.includes(params.sheet) ? params.sheet : currentTab;

  let sheet: string[][];
  try {
    const portal = await readPortal(true, tab);
    sheet = portal.sheet;
    mergeSheetSubjects(cfg, sheet);
  } catch {
    return messageView(ERRORS.storage);
  }

  const sessionDef = cfg.sessions.find((s) => s.tab === tab);
  const sessionName = sessionDef?.name ?? tab;
  const cls =
    allowedClasses.find((c) => c.key === params.class) ??
    allowedClasses.find((c) => normalizeName(c.name) === normalizeName(params.class ?? "")) ??
    allowedClasses[0];

  const terms = termsForClass(sheet, cls, sessionDef?.activeTerm ?? TERMS[0]);
  const activeTerm = sessionDef?.activeTerm ?? terms[0];
  const term =
    terms.find((t) => t.toLowerCase() === (params.term ?? "").trim().toLowerCase()) ??
    terms.find((t) => t.toLowerCase() === activeTerm.trim().toLowerCase()) ??
    terms[0];

  const broadsheet = buildBroadsheet(
    sheet,
    cls.name,
    cls.key,
    term,
    visibleKeysForClass(cfg, cls.name)
  );

  return (
    <main className="page broadsheet-page">
      <BroadsheetPrintControls title={`Broadsheet - ${cls.name} - ${term} - ${sessionName}`} />

      <section className="panel no-print">
        <h2>Choose a class and a term · اختر الصف والفترة</h2>
        <form method="get" action="/broadsheet" className="p-form">
          <div className="p-row">
            <div className="p-field">
              <label htmlFor="bsSheet">Session · الفصل الدراسي</label>
              <select className="p-select" id="bsSheet" name="sheet" defaultValue={tab}>
                {tabs.map((name) => {
                  const def = cfg.sessions.find((s) => s.tab === name);
                  return (
                    <option key={name} value={name}>
                      {def?.name ?? name}
                      {name === currentTab ? " · current · الحالي" : ""}
                    </option>
                  );
                })}
              </select>
            </div>
            <div className="p-field">
              <label htmlFor="bsClass">Class · الصف</label>
              <select className="p-select" id="bsClass" name="class" defaultValue={cls.key}>
                {allowedClasses.map((item) => (
                  <option key={item.key} value={item.key}>
                    {item.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="p-field">
              <label htmlFor="bsTerm">Term · الفترة</label>
              <select className="p-select" id="bsTerm" name="term" defaultValue={term}>
                {terms.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <button className="btn btn-primary btn-sm" type="submit">
              Show broadsheet · عرض الكشف
            </button>
          </div>
        </form>
      </section>

      {broadsheet.students.length === 0 ? (
        <section className="panel">
          <p className="p-sub">
            No students with marks for this class and term yet.
            <span className="ar inline-ar2" dir="rtl">
              لا يوجد طلاب بعلامات لهذا الصف وهذه الفترة بعد.
            </span>
          </p>
        </section>
      ) : (
        <article className="broadsheet">
          <header className="broadsheet-head">
            <img
              className="slip-logo"
              src="/logo.webp"
              alt="Darul Ma'rifah Academy crest"
              width={72}
              height={72}
            />
            <div className="broadsheet-titles">
              <p className="ar broadsheet-ar-name">أكاديمية دار المعرفة القرآنية</p>
              <h2>DARU&apos;L-MA&apos;RIFAH ACADEMY</h2>
              <p className="broadsheet-address">
                Abiola Ajani Street, Mountain View Estate, Sobi Road, Ilorin
              </p>
              <p className="broadsheet-kind">
                Class Broadsheet · كشف نتائج الصف
              </p>
            </div>
            <div className="broadsheet-meta">
              <div>
                Class · الصف <strong>{cls.name}</strong>
              </div>
              <div>
                Term · الفترة <strong>{term}</strong>
              </div>
              <div>
                Session · العام الدراسي <strong>{sessionName}</strong>
              </div>
            </div>
          </header>

          <table className="broadsheet-table">
            <thead>
              <tr>
                <th className="b-student">
                  Student <span className="ar b-th-ar">الطالب</span>
                </th>
                {broadsheet.subjects.map((subject) => {
                  const arabic = subjectArabic(cfg, subject.key, subject.name);
                  return (
                    <th className="num b-subject" key={subject.key}>
                      <span className="b-subj-en">{subject.name}</span>
                      {arabic ? (
                        <span className="ar b-subj-ar">{arabic}</span>
                      ) : null}
                    </th>
                  );
                })}
                <th className="num">
                  Total <span className="ar b-th-ar">المجموع</span>
                </th>
                <th className="num">
                  Average <span className="ar b-th-ar">المتوسط</span>
                </th>
                <th className="num">
                  Grade <span className="ar b-th-ar">التقدير</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {broadsheet.students.map((student) => (
                <tr key={student.row}>
                  <td className="b-student">
                    <span className="b-name">{student.name}</span>
                    {student.admissionNo ? (
                      <span className="muted b-adm">{student.admissionNo}</span>
                    ) : null}
                  </td>
                  {student.totals.map((value, index) => (
                    <td className="num" key={broadsheet.subjects[index].key}>
                      {value === null ? "—" : value}
                    </td>
                  ))}
                  <td className="num b-total">{student.total}</td>
                  <td className="num b-average">
                    {student.average === null ? "—" : `${student.average.toFixed(2)}%`}
                  </td>
                  <td className="num b-grade">
                    {student.average === null ? (
                      "—"
                    ) : (
                      <span className="grade-pill">{student.grade}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <p className="broadsheet-foot">
            Students: <strong>{broadsheet.students.length}</strong> · Subject: CA (40) + Exam (60) = 100 ·
            Average = mean of the subjects with marks · Printed {new Date().toLocaleDateString("en-GB", {
              day: "2-digit",
              month: "long",
              year: "numeric",
            })}
            <span className="ar broadsheet-foot-ar" dir="rtl">
              عدد الطلاب: {broadsheet.students.length} · درجة المادة: أعمال السنة (40) + الامتحان (60) = 100 · المتوسط = معدل المواد التي فيها علامات · طُبع في {new Date().toLocaleDateString("en-GB", {
                day: "2-digit",
                month: "long",
                year: "numeric",
              })}
            </span>
          </p>

          <div className="signatures">
            <div>Class Teacher · المعلم</div>
            <div>Principal · المدير</div>
            <div>School Stamp · ختم المدرسة</div>
          </div>
        </article>
      )}
    </main>
  );
}
