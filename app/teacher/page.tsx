import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { bridgeConfigured, readPortal, type PortalSnapshot } from "@/lib/bridge";
import {
  TERMS,
  normalizeName,
  subjectArabic,
  termRank,
  type PortalConfig,
} from "@/lib/portal";
import { buildLayout } from "@/lib/sheet-layout";
import { toNumber } from "@/lib/sheet";
import ResultForm, { type FormSubject } from "./result-form";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Enter results — Darul Ma'rifah Academy",
  robots: { index: false, follow: false },
};

const SAVED: Record<string, string> = {
  result: "Result saved. · تم حفظ النتيجة.",
  "subjects-saved": "Subjects saved for this class. · تم حفظ مواد هذا الصف.",
  "subject-added": "Subject added to this class. · تمت إضافة المادة إلى هذا الصف.",
  "subject-removed":
    "Subject removed from this class. Its columns and marks stay in the sheet. · تمت إزالة المادة من هذا الصف، وتبقى أعمدتها وعلاماتها في الجدول.",
  "subject-created":
    "Subject created, two columns were added to the sheet, and it is on for this class. · تم إنشاء المادة وإضافة عمودين في الجدول وتفعيلها لهذا الصف.",
};

const ERRORS: Record<string, string> = {
  storage: "The portal storage did not answer. Try again. · لم يستجب مخزن البوابة، حاول مرة أخرى.",
  account: "This teacher account was not found. Ask the admin. · لم يعد حساب المعلم موجوداً، راجع الإدارة.",
  class: "You cannot edit that class. · لا يمكنك تعديل هذا الصف.",
  student: "That student is not in this class. · هذا الطالب ليس في هذا الصف.",
  mark: "A mark must be between 0 and 100. · العلامة يجب أن تكون بين 0 و 100.",
  present: "Times present must be between 0 and 366. · عدد مرات الحضور يجب أن يكون بين 0 و 366.",
  "no-subjects": "Pick at least one subject. · اختر مادة واحدة على الأقل.",
  "subject-name": "Enter a subject name without commas. · أدخل اسم مادة بدون فواصل.",
  "subject-exists": "That subject already exists. · هذه المادة موجودة بالفعل.",
  "subject-missing": "Choose a subject from the list. · اختر مادة من القائمة.",
  "last-subject":
    "A class needs at least one subject. Add another subject before you remove this one. · يحتاج الصف إلى مادة واحدة على الأقل، أضف مادة أخرى قبل إزالة هذه.",
  unknown: "Unknown action. · إجراء غير معروف.",
};

type Params = {
  sheet?: string;
  class?: string;
  term?: string;
  student?: string;
  saved?: string;
  error?: string;
};

function href(current: Params, change: Params): string {
  const merged = { ...current, ...change };
  const query = new URLSearchParams();
  if (merged.sheet) query.set("sheet", merged.sheet);
  if (merged.class) query.set("class", merged.class);
  if (merged.term) query.set("term", merged.term);
  if (merged.student) query.set("student", merged.student);
  return `/teacher?${query.toString()}`;
}

function Shell({ name, isAdmin, children }: { name: string; isAdmin: boolean; children: React.ReactNode }) {
  return (
    <main className="portal">
      <header className="portal-head">
        <div>
          <p className="portal-kicker">Darul Ma&apos;rifah Academy</p>
          <h1>Result entry · إدخال النتائج</h1>
          <p className="portal-who">
            {name} ·{" "}
            {new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric" })}
          </p>
        </div>
        <nav className="portal-nav">
          <Link className="nav-pill" href="/teacher/dashboard">
            Dashboard · لوحة المعلم
          </Link>
          <Link className="nav-pill" href="/teacher/status">
            Status · حالة الإدخال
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

function Flash({ saved, error }: { saved?: string; error?: string }) {
  if (saved && SAVED[saved]) {
    return (
      <div className="notice" role="status">
        {SAVED[saved]}
      </div>
    );
  }
  if (error) {
    return (
      <div className="error" role="alert">
        {ERRORS[error] ?? ERRORS.storage}
      </div>
    );
  }
  return null;
}

export default async function TeacherPage({ searchParams }: { searchParams: Promise<Params> }) {
  const session = await requireStaff();
  const params = await searchParams;
  const isAdmin = session.role === "admin";
  const displayName = isAdmin ? "Administrator · المدير" : session.name;

  if (!bridgeConfigured()) {
    return (
      <Shell name={displayName} isAdmin={isAdmin}>
        <section className="panel">
          <Flash error="storage" />
        </section>
      </Shell>
    );
  }

  let portal: PortalSnapshot;
  try {
    portal = await readPortal(true, params.sheet ?? null);
  } catch {
    return (
      <Shell name={displayName} isAdmin={isAdmin}>
        <section className="panel">
          <Flash error="storage" />
        </section>
      </Shell>
    );
  }

  const config: PortalConfig | null = portal.config;
  const teacher = isAdmin ? null : config?.teachers.find((t) => t.id === session.id);
  if (!config || (!isAdmin && !teacher)) {
    return (
      <Shell name={displayName} isAdmin={isAdmin}>
        <section className="panel">
          <Flash error="account" />
        </section>
      </Shell>
    );
  }

  const allowedKeys = isAdmin
    ? config.classes.map((c) => c.key)
    : (teacher as { classes: string[] }).classes;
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

  const sessions = portal.tabs.length > 0 ? portal.tabs : [portal.tab];
  const activeSheet = portal.tab || sessions[0];
  const activeClass = classes.find((c) => c.key === params.class) ?? classes[0];

  const layout = buildLayout(portal.sheet[0] ?? []);
  const classIndex = layout.meta.className;
  const nameIndex = layout.meta.name;
  const admissionIndex = layout.meta.admissionNo;
  const termIndex = layout.meta.term;
  const presentIndex = layout.meta.timesPresent;
  const openedIndex = layout.meta.schoolOpened;
  const tokenIndex = layout.meta.token;

  // Terms present in the selected session sheet, newest first.
  const termSet = new Set<string>();
  if (termIndex !== undefined) {
    for (const row of portal.sheet.slice(1)) {
      const term = String(row[termIndex] ?? "").trim();
      if (term && (tokenIndex === undefined || String(row[tokenIndex] ?? "").trim() !== "")) {
        termSet.add(term);
      }
    }
  }
  const availableTerms =
    termSet.size > 0 ? [...termSet].sort((a, b) => termRank(b) - termRank(a)) : [TERMS[0]];
  const sessionDef = config.sessions.find((s) => s.tab === activeSheet);
  const activeTerm =
    availableTerms.find((t) => t.trim().toLowerCase() === (params.term ?? "").trim().toLowerCase()) ??
    availableTerms.find(
      (t) => t.trim().toLowerCase() === (sessionDef?.activeTerm ?? "").trim().toLowerCase()
    ) ??
    availableTerms[0];

  const visible = new Set(activeClass.subjects);
  const slots = layout.subjects.filter(
    (s) => visible.has(s.key) && (s.ca !== undefined || s.exam !== undefined)
  );

  const students: { row: number; name: string; admissionNo: string; hasMarks: boolean }[] = [];
  if (classIndex !== undefined) {
    portal.sheet.slice(1).forEach((row, index) => {
      if (normalizeName(row[classIndex] ?? "") !== activeClass.key) return;
      if (tokenIndex !== undefined && String(row[tokenIndex] ?? "").trim() === "") return;
      const rowTerm = termIndex === undefined ? "" : String(row[termIndex] ?? "").trim();
      if (rowTerm.toLowerCase() !== activeTerm.trim().toLowerCase()) return;
      const name = nameIndex === undefined ? "" : String(row[nameIndex] ?? "").trim();
      if (!name) return;
      const hasMarks = slots.some(
        (slot) =>
          (slot.ca !== undefined && String(row[slot.ca] ?? "").trim() !== "") ||
          (slot.exam !== undefined && String(row[slot.exam] ?? "").trim() !== "")
      );
      students.push({
        row: index + 2,
        name,
        admissionNo: admissionIndex === undefined ? "" : String(row[admissionIndex] ?? "").trim(),
        hasMarks,
      });
    });
  }

  const selectedRow = Number(params.student ?? 0);
  const student = students.find((s) => s.row === selectedRow) ?? null;
  let formSubjects: FormSubject[] = [];
  let timesPresent = "";
  let schoolOpened: number | null = config.settings.schoolOpened;
  let promote = "";

  if (student) {
    const raw = portal.sheet[student.row - 1] ?? [];
    formSubjects = slots.map((slot) => ({
      key: slot.key,
      name: slot.subject,
      nameAr: subjectArabic(config, slot.key, slot.subject),
      hasCa: slot.ca !== undefined,
      hasExam: slot.exam !== undefined,
      ca: slot.ca === undefined ? "" : String(raw[slot.ca] ?? "").trim(),
      exam: slot.exam === undefined ? "" : String(raw[slot.exam] ?? "").trim(),
    }));
    timesPresent = presentIndex === undefined ? "" : String(raw[presentIndex] ?? "").trim();
    if (schoolOpened === null && openedIndex !== undefined) {
      schoolOpened = toNumber(String(raw[openedIndex] ?? ""));
    }
    promote = config.promotions[`${activeSheet}!${student.row}`] ?? "";
  }

  const base: Params = { sheet: activeSheet, class: activeClass.key, term: activeTerm };

  return (
    <Shell name={displayName} isAdmin={isAdmin}>
      <Flash saved={params.saved} error={params.error} />

      <section className="panel">
        <h2>1. Session · الفصل الدراسي</h2>
        <nav className="portal-nav portal-nav-dark">
          {sessions.map((tab) => (
            <Link
              key={tab}
              className={tab === activeSheet ? "nav-pill on" : "nav-pill"}
              href={href({}, { sheet: tab })}
            >
              {tab}
            </Link>
          ))}
        </nav>
      </section>

      <section className="panel">
        <h2>2. Class · الصف</h2>
        <nav className="portal-nav portal-nav-dark">
          {classes.map((cls) => (
            <Link
              key={cls.key}
              className={cls.key === activeClass.key ? "nav-pill on" : "nav-pill"}
              href={href({}, { ...base, class: cls.key, term: "" })}
            >
              {cls.name}
            </Link>
          ))}
        </nav>
      </section>

      <section className="panel">
        <h2>3. Term · الفترة</h2>
        <nav className="portal-nav portal-nav-dark">
          {availableTerms.map((term) => (
            <Link
              key={term}
              className={term === activeTerm ? "nav-pill on" : "nav-pill"}
              href={href({}, { ...base, term })}
            >
              {term}
            </Link>
          ))}
        </nav>
        <p className="p-sub portal-gap">
          Session sheet: <strong>{activeSheet}</strong>. All terms of a session live in one
          sheet.
          <span className="ar inline-ar2" dir="rtl">
            جميع الفترات الخاصة بالفصل الدراسي موجودة في ورقة واحدة.
          </span>
        </p>
      </section>

      <section className="panel">
        <h2>Subjects for {activeClass.name} · مواد الصف</h2>
        <p className="p-sub">
          These are the subjects this class offers. Remove a subject when this class does not take
          it. It then disappears from the entry form and the result slip for this class, and its
          marks stay in the sheet. Add it again when the class needs it.
          <span className="ar inline-ar2" dir="rtl">
            هذه المواد التي يقدمها هذا الصف. أزل المادة إذا لم يكن هذا الصف يدرسها، فتختفي من استمارة الإدخال وكشف النتيجة لهذا الصف، وتبقى علاماتها في الجدول. أضفها مرة أخرى عند الحاجة.
          </span>
        </p>

        <div className="table-wrap">
          <table className="p-table">
            <thead>
              <tr>
                <th>Subject · المادة</th>
                <th>Arabic name · الاسم العربي</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {activeClass.subjects
                .map((key) => config.subjects.find((subject) => subject.key === key))
                .filter((subject): subject is NonNullable<typeof subject> => Boolean(subject))
                .map((subject) => (
                  <tr key={subject.key}>
                    <td>{subject.name}</td>
                    <td>
                      {subject.nameAr ? (
                        <span dir="rtl">{subject.nameAr}</span>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                    <td className="num">
                      <form method="post" action="/api/teacher/subjects">
                        <input type="hidden" name="action" value="subject.remove" />
                        <input type="hidden" name="sheet" value={activeSheet} />
                        <input type="hidden" name="classKey" value={activeClass.key} />
                        <input type="hidden" name="term" value={activeTerm} />
                        <input type="hidden" name="subjectKey" value={subject.key} />
                        <button className="btn btn-ghost btn-sm btn-danger-ghost" type="submit">
                          Remove · إزالة
                        </button>
                      </form>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>

        {config.subjects.filter((subject) => !activeClass.subjects.includes(subject.key))
          .length > 0 && (
          <form method="post" action="/api/teacher/subjects" className="p-form portal-gap">
            <input type="hidden" name="action" value="subjects.add" />
            <input type="hidden" name="sheet" value={activeSheet} />
            <input type="hidden" name="classKey" value={activeClass.key} />
            <input type="hidden" name="term" value={activeTerm} />
            <div className="p-row">
              <div className="p-field">
                <label htmlFor="addSubject">Add a subject to this class · أضف مادة لهذا الصف</label>
                <select className="p-select" id="addSubject" name="subjectKey" required defaultValue="">
                  <option value="">Choose a subject · اختر مادة</option>
                  {config.subjects
                    .filter((subject) => !activeClass.subjects.includes(subject.key))
                    .map((subject) => (
                      <option key={subject.key} value={subject.key}>
                        {subject.name}
                      </option>
                    ))}
                </select>
              </div>
            </div>
            <div>
              <button className="btn btn-primary btn-sm" type="submit">
                Add subject · إضافة
              </button>
            </div>
          </form>
        )}

        <details className="create-panel portal-gap">
          <summary>Create a new subject for this class · إنشاء مادة جديدة لهذا الصف</summary>
          <form method="post" action="/api/teacher/subjects" className="p-form">
            <input type="hidden" name="action" value="subject.create" />
            <input type="hidden" name="sheet" value={activeSheet} />
            <input type="hidden" name="classKey" value={activeClass.key} />
            <input type="hidden" name="term" value={activeTerm} />
            <div className="p-row">
              <div className="p-field">
                <label htmlFor="subjectName">Subject name (English) · اسم المادة</label>
                <input
                  className="p-input"
                  id="subjectName"
                  name="name"
                  required
                  placeholder="e.g. Physics"
                />
              </div>
              <div className="p-field">
                <label htmlFor="subjectNameAr">Arabic name (optional) · الاسم العربي</label>
                <input className="p-input" id="subjectNameAr" name="nameAr" placeholder="الفيزياء" />
              </div>
            </div>
            <p className="p-sub">
              This adds two columns to the sheet (&quot;NAME CA&quot; and &quot;NAME Exam&quot;) and
              turns the subject on for {activeClass.name} only.
              <span className="ar inline-ar2" dir="rtl">
                تضيف عمودين في الجدول: أعمال السنة والامتحان، وتفعّل المادة لهذا الصف فقط.
              </span>
            </p>
            <div>
              <button className="btn btn-primary btn-sm" type="submit">
                Create subject · إنشاء
              </button>
            </div>
          </form>
        </details>
      </section>

      <section className="panel">
        <h2>
          4. Student · الطالب — {activeClass.name} · {activeTerm} · {students.length} students
        </h2>
        {students.length === 0 && (
          <p className="p-sub">
            No students for this class and term in this session sheet.
            <span className="ar inline-ar2" dir="rtl">
              لا يوجد طلاب لهذا الصف وهذه الفترة في هذه الورقة.
            </span>
          </p>
        )}
        {students.length > 0 && (
          <div className="table-wrap">
            <table className="p-table">
              <thead>
                <tr>
                  <th>Student · الطالب</th>
                  <th>Admission no. · رقم القيد</th>
                  <th>Result · النتيجة</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {students.map((item) => (
                  <tr key={item.row} className={student?.row === item.row ? "on" : undefined}>
                    <td>{item.name}</td>
                    <td>{item.admissionNo || "—"}</td>
                    <td>{item.hasMarks ? "Entered · مُدخلة" : "Not entered · غير مُدخلة"}</td>
                    <td className="num">
                      <Link
                        className="btn btn-ghost btn-sm"
                        href={href({}, { ...base, student: String(item.row) })}
                      >
                        {student?.row === item.row ? "Editing" : "Edit"} · تعديل
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {student && (
        <section className="panel">
          <ResultForm
            key={`${activeSheet}-${student.row}`}
            sheet={activeSheet}
            term={activeTerm}
            classKey={activeClass.key}
            row={student.row}
            studentName={student.name}
            subjects={formSubjects}
            timesPresent={timesPresent}
            schoolOpened={schoolOpened}
            promote={promote}
            classes={config.classes.map((cls) => ({ key: cls.key, name: cls.name }))}
          />
        </section>
      )}
    </Shell>
  );
}
