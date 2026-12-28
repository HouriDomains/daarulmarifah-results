import Link from "next/link";
import { authConfigured, requireAdmin } from "@/lib/auth";
import { bridgeConfigured, readPortal, saveConfig } from "@/lib/bridge";
import {
  STAGES,
  TERMS,
  ensureSessions,
  normalizeName,
  nextTermName,
  seedConfig,
  type ClassDef,
  type PortalConfig,
  type Stage,
  type SubjectDef,
} from "@/lib/portal";
import { buildLayout, type SheetLayout } from "@/lib/sheet-layout";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Admin — Darul Ma'rifah Academy",
  robots: { index: false, follow: false },
};

const SAVED: Record<string, string> = {
  "class-created": "Class created. · تم إنشاء الصف.",
  "class-saved": "Class saved. · تم حفظ الصف.",
  "class-deleted": "Class deleted. · تم حذف الصف.",
  "subject-created": "Subject created, two columns were added to the sheet, and it is on for this class. · تم إنشاء المادة وإضافة عمودين في الجدول وتفعيلها لهذا الصف.",
  "subject-saved": "Subject saved. · تم حفظ المادة.",
  "subject-deleted": "Subject deleted. · تم حذف المادة.",
  "teacher-created": "Teacher added. · تمت إضافة المعلم.",
  "teacher-saved": "Teacher saved. · تم حفظ بيانات المعلم.",
  "teacher-password-reset":
    "Teacher password reset. Give the new password to the teacher. · تم تصفير كلمة مرور المعلم.",
  "admin-password-reset": "Admin password changed. · تم تغيير كلمة مرور المدير.",
  "teacher-deleted": "Teacher removed. · تم حذف المعلم.",
  "settings-saved": "Settings saved. · تم حفظ الإعدادات.",
  "session-created": "New session sheet created. · تم إنشاء ورقة الفصل الدراسي الجديد.",
  "session-saved": "Session saved. · تم حفظ الفصل الدراسي.",
  "session-deleted": "Session deleted. · تم حذف الفصل الدراسي.",
  "session-active": "This session is now the current session. · أصبح هذا الفصل هو الفصل الحالي.",
  "term-started": "The next term rows are ready. · تم إنشاء صفوف الفترة القادمة.",
};

const ERRORS: Record<string, string> = {
  "no-bridge": "The portal storage is not connected yet. · لم يتم ربط مخزن البوابة بعد.",
  "class-name": "Enter a class name. · أدخل اسم الصف.",
  "class-stage": "Choose a stage. · اختر المرحلة.",
  "no-subjects": "Pick at least one subject. · اختر مادة واحدة على الأقل.",
  "class-exists": "That class already exists. · هذا الصف موجود بالفعل.",
  "class-missing": "That class was not found. · لم يتم العثور على الصف.",
  "subject-name": "Enter a subject name without commas. · أدخل اسم مادة بدون فواصل.",
  "subject-exists": "That subject already exists. · هذه المادة موجودة بالفعل.",
  "subject-class": "Choose a class for the new subject. · اختر صفاً للمادة الجديدة.",
  "subject-missing": "That subject was not found. · لم يتم العثور على المادة.",
  "teacher-name": "Enter the teacher name. · أدخل اسم المعلم.",
  "teacher-username":
    "The username needs 3 or more letters, numbers, dots, dashes or underscores. · اسم المستخدم يحتاج 3 أحرف على الأقل.",
  "teacher-password":
    "The password must be 6 characters or more. · كلمة المرور يجب ألا تقل عن 6 أحرف.",
  "teacher-classes":
    "Pick at least one class for the teacher. · اختر صفاً واحداً على الأقل للمعلم.",
  "teacher-exists": "That username is already used. · اسم المستخدم مستخدم بالفعل.",
  "teacher-missing": "That teacher was not found. · لم يتم العثور على المعلم.",
  "password-mismatch": "The two passwords are not the same. · كلمتا المرور غير متطابقتين.",
  "admin-current": "The current admin password is wrong. · كلمة مرور المدير الحالية غير صحيحة.",
  "admin-password":
    "The new password must be 6 characters or more. · كلمة المرور الجديدة يجب ألا تقل عن 6 أحرف.",
  "settings-opened":
    "Enter the number of times school opened (0 to 366). · أدخل عدد مرات فتح المدرسة (من 0 إلى 366).",
  "settings-resume": "Enter a valid date. · أدخل تاريخاً صحيحاً.",
  storage: "The portal storage did not answer. Try again. · لم يستجب مخزن البوابة، حاول مرة أخرى.",
  unknown: "Unknown action. · إجراء غير معروف.",
  "session-name": "Enter a session name. · أدخل اسم الفصل الدراسي.",
  "session-exists": "A sheet with that session name already exists. · توجد ورقة بهذا الاسم بالفعل.",
  "session-empty": "Pick at least one student to promote or add one new student. · اختر طالباً واحداً على الأقل أو أضف طالباً جديداً.",
  "session-class": "Choose a class for every promoted or new student. · اختر صفاً لكل طالب.",
  "session-missing": "That session was not found. · لم يتم العثور على هذا الفصل الدراسي.",
  "session-last": "You cannot delete the only session. · لا يمكن حذف الفصل الدراسي الوحيد.",
  "session-current":
    "This is the current session. Make another session current before you delete it. · هذا هو الفصل الحالي، اجعل فصلاً آخر حالياً قبل حذفه.",
  "session-confirm":
    "Confirm the session deletion first. · يجب تأكيد حذف الفصل الدراسي أولاً.",
  "term-invalid": "Choose First Term, Second Term or Third Term. · اختر الفترة الأولى أو الثانية أو الثالثة.",
  "term-last": "This sheet already has all three terms. · هذه الورقة تحتوي الفترات الثلاث بالفعل.",
};

const STAGE_NAMES: Record<Stage, string> = {
  SS: "SS (senior secondary)",
  JSS: "JSS (junior secondary)",
  Primary: "Primary",
  Nursery: "Nursery / KG",
};

function Shell({ active, children }: { active: string; children: React.ReactNode }) {
  return (
    <main className="portal">
      <header className="portal-head">
        <div>
          <p className="portal-kicker">Darul Ma&apos;rifah Academy</p>
          <h1>Admin panel · لوحة الإدارة</h1>
        </div>
        <nav className="portal-nav">
          <Link
            className={active === "classes" ? "nav-pill on" : "nav-pill"}
            href="/admin?tab=classes"
          >
            Classes &amp; subjects · الصفوف والمواد
          </Link>
          <Link
            className={active === "teachers" ? "nav-pill on" : "nav-pill"}
            href="/admin?tab=teachers"
          >
            Teachers · المعلمون
          </Link>
          <Link
            className={active === "session" ? "nav-pill on" : "nav-pill"}
            href="/admin?tab=session"
          >
            Session · الجلسة
          </Link>
          <Link
            className={active === "settings" ? "nav-pill on" : "nav-pill"}
            href="/admin?tab=settings"
          >
            Settings · الإعدادات
          </Link>
          <Link className="nav-pill" href="/teacher">
            Enter results · إدخال النتائج
          </Link>
          <Link className="nav-pill" href="/broadsheet">
            Broadsheet · كشف الصف
          </Link>
          <Link className="nav-pill" href="/admin/tokens">
            Tokens · رموز النتائج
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

function SubjectChecks({
  subjects,
  selected,
}: {
  subjects: SubjectDef[];
  selected: string[];
}) {
  const on = new Set(selected);
  return (
    <div className="checks">
      {subjects.map((subject) => (
        <label className="check" key={subject.key}>
          <input type="checkbox" name="subjects" value={subject.key} defaultChecked={on.has(subject.key)} />
          <span>
            {subject.name}
            {subject.nameAr ? (
              <span className="check-ar" dir="rtl">
                {subject.nameAr}
              </span>
            ) : null}
          </span>
        </label>
      ))}
    </div>
  );
}

function StageSelect({ value }: { value: Stage }) {
  return (
    <select className="p-select" name="stage" defaultValue={value} aria-label="Class stage">
      {STAGES.map((stage) => (
        <option key={stage} value={stage}>
          {STAGE_NAMES[stage]}
        </option>
      ))}
    </select>
  );
}

function ClassChecks({
  classes,
  selected,
}: {
  classes: ClassDef[];
  selected: string[];
}) {
  const on = new Set(selected);
  return (
    <div className="checks checks-short">
      {classes.map((cls) => (
        <label className="check" key={cls.key}>
          <input type="checkbox" name="classes" value={cls.key} defaultChecked={on.has(cls.key)} />
          <span>{cls.name}</span>
        </label>
      ))}
    </div>
  );
}

function SetupPanel() {
  return (
    <section className="panel">
      <h2>Connect the portal storage · ربط مخزن البوابة</h2>
      <p className="p-sub">
        The staff portal saves teachers, classes and marks into the school spreadsheet. It
        needs a small Apps Script bridge before it can save anything.
      </p>
      <ol className="setup-list">
        <li>
          Open the school spreadsheet, then <strong>Extensions → Apps Script</strong>.
        </li>
        <li>
          Paste the code from <code>google-apps-script/Code.gs</code> in this project. Put your
          bridge secret in place of the placeholder.
        </li>
        <li>
          Click <strong>Deploy → New deployment → Web app</strong>. Set &quot;Execute as:
          Me&quot; and &quot;Who has access: Anyone&quot;. Copy the web app URL.
        </li>
        <li>
          Add these environment variables in Vercel, then redeploy: <code>PORTAL_BRIDGE_URL</code>{" "}
          (the web app URL), <code>PORTAL_BRIDGE_SECRET</code> (the same secret),{" "}
          <code>PORTAL_SECRET</code>, <code>ADMIN_USERNAME</code> and <code>ADMIN_PASSWORD</code>.
        </li>
      </ol>
      <p className="p-sub ar" dir="rtl">
        اربط مخزن البوابة عبر نشر كود Apps Script الموجود في المجلد google-apps-script، ثم أضف
        المتغيرات المذكورة في إعدادات Vercel.
      </p>
    </section>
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

function ClassesTab({
  config,
  studentCount,
}: {
  config: PortalConfig;
  studentCount: Map<string, number>;
}) {
  const ordered = [...config.classes].sort(
    (a, b) => STAGES.indexOf(a.stage) - STAGES.indexOf(b.stage) || a.name.localeCompare(b.name)
  );

  return (
    <>
      <section className="panel">
        <h2>Classes &amp; subjects · الصفوف والمواد</h2>
        <p className="p-sub">
          Tick the subjects each class offers. Unticked subjects do not show on the report
          card or in the teacher form.
          <span className="ar inline-ar2" dir="rtl">
            حدد المواد الظاهرة لكل صف؛ المواد غير المحددة لا تظهر في كشف النتيجة ولا في نموذج المعلم.
          </span>
        </p>

        {ordered.length === 0 && (
          <p className="p-sub">No classes yet. Create the first class below. · لا توجد صفوف بعد.</p>
        )}

        {ordered.map((cls) => (
          <article className="class-card" key={cls.key}>
            <form method="post" action="/api/admin">
              <input type="hidden" name="action" value="class.update" />
              <input type="hidden" name="classKey" value={cls.key} />
              <div className="class-head">
                <h3>
                  {cls.name}{" "}
                  <span className="muted">
                    · {studentCount.get(cls.key) ?? 0} students in the sheet · {cls.subjects.length}{" "}
                    subjects
                  </span>
                </h3>
                <div className="class-tools">
                  <StageSelect value={cls.stage} />
                  <button className="btn btn-primary btn-sm" type="submit">
                    Save · حفظ
                  </button>
                </div>
              </div>
              <div className="p-row">
                <div className="p-field">
                  <label htmlFor={`className-${cls.key}`}>
                    Class name (as written in the sheet) · اسم الصف
                  </label>
                  <input
                    className="p-input"
                    id={`className-${cls.key}`}
                    name="name"
                    defaultValue={cls.name}
                    required
                  />
                </div>
              </div>
              <SubjectChecks subjects={config.subjects} selected={cls.subjects} />
            </form>
            <form method="post" action="/api/admin" className="delete-form">
              <input type="hidden" name="action" value="class.delete" />
              <input type="hidden" name="classKey" value={cls.key} />
              <button className="btn btn-ghost btn-sm btn-danger-ghost" type="submit">
                Delete class · حذف الصف
              </button>
            </form>
          </article>
        ))}
      </section>

      <section className="panel">
        <h2>Subjects · المواد</h2>
        <p className="p-sub">
          Rename a subject or delete it. Renaming also updates the sheet column headers. Deleting
          hides the subject on every class and on the result slip; its columns and marks stay in
          the sheet.
          <span className="ar inline-ar2" dir="rtl">
            عدّل اسم المادة أو احذفها. التعديل يغيّر عناوين الأعمدة في الجدول، والحذف يخفي المادة من جميع الصفوف وكشوف النتائج مع بقاء الأعمدة والعلامات في الجدول.
          </span>
        </p>
        {config.subjects.length === 0 && (
          <p className="p-sub">No subjects yet. · لا توجد مواد بعد.</p>
        )}
        {config.subjects.map((subject) => (
          <article className="class-card" key={subject.key}>
            <form method="post" action="/api/admin" className="p-form">
              <input type="hidden" name="action" value="subject.update" />
              <input type="hidden" name="subjectKey" value={subject.key} />
              <div className="p-row">
                <div className="p-field">
                  <label htmlFor={`subjectName-${subject.key}`}>
                    Subject name (English) · اسم المادة
                  </label>
                  <input
                    className="p-input"
                    id={`subjectName-${subject.key}`}
                    name="name"
                    defaultValue={subject.name}
                    required
                  />
                </div>
                <div className="p-field">
                  <label htmlFor={`subjectNameAr-${subject.key}`}>
                    Arabic name (optional) · الاسم العربي
                  </label>
                  <input
                    className="p-input"
                    id={`subjectNameAr-${subject.key}`}
                    name="nameAr"
                    defaultValue={subject.nameAr}
                  />
                </div>
              </div>
              <div>
                <button className="btn btn-primary btn-sm" type="submit">
                  Save subject · حفظ المادة
                </button>
              </div>
            </form>
            <form method="post" action="/api/admin" className="delete-form">
              <input type="hidden" name="action" value="subject.delete" />
              <input type="hidden" name="subjectKey" value={subject.key} />
              <button className="btn btn-ghost btn-sm btn-danger-ghost" type="submit">
                Delete subject · حذف المادة
              </button>
            </form>
          </article>
        ))}
      </section>

      <details className="panel create-panel">
        <summary>Create a new class · إنشاء صف جديد</summary>
        <form method="post" action="/api/admin" className="p-form">
          <input type="hidden" name="action" value="class.create" />
          <div className="p-row">
            <div className="p-field">
              <label>Class name (as written in the sheet) · اسم الصف</label>
              <input className="p-input" name="name" required placeholder="e.g. SS 2 A" />
            </div>
            <div className="p-field">
              <label>Stage · المرحلة</label>
              <StageSelect value="SS" />
            </div>
          </div>
          <div className="p-fieldset">
            <p className="p-legend">Subjects visible to this class · المواد الظاهرة للصف</p>
            <SubjectChecks subjects={config.subjects} selected={config.subjects.map((s) => s.key)} />
          </div>
          <div>
            <button className="btn btn-primary btn-sm" type="submit">
              Create class · إنشاء
            </button>
          </div>
        </form>
      </details>

      <details className="panel create-panel">
        <summary>Create a new subject · إنشاء مادة جديدة</summary>
        <form method="post" action="/api/admin" className="p-form">
          <input type="hidden" name="action" value="subject.create" />
          <div className="p-row">
            <div className="p-field">
              <label>Subject name (English) · اسم المادة</label>
              <input className="p-input" name="name" required placeholder="e.g. Physics" />
            </div>
            <div className="p-field">
              <label>Arabic name (optional) · الاسم العربي</label>
              <input className="p-input" name="nameAr" placeholder="الفيزياء" />
            </div>
            <div className="p-field">
              <label htmlFor="subjectClass">Class · الصف</label>
              <select className="p-select" id="subjectClass" name="classKey" required defaultValue="">
                <option value="">Choose a class · اختر الصف</option>
                {ordered.map((cls) => (
                  <option key={cls.key} value={cls.key}>
                    {cls.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <p className="p-sub">
            A new subject adds two columns to the school sheet: &quot;NAME CA&quot; and
            &quot;NAME Exam&quot;. It turns on only for the class you choose. Tick or untick it
            later in that class&apos;s subject list.
            <span className="ar inline-ar2" dir="rtl">
              إضافة مادة جديدة تضيف عمودين في الجدول: أعمال السنة والامتحان، وتُفعّل للصف الذي تختاره فقط. يمكنك تحديدها أو إلغاؤها لاحقاً من قائمة مواد الصف.
            </span>
          </p>
          <div>
            <button className="btn btn-primary btn-sm" type="submit">
              Create subject · إنشاء
            </button>
          </div>
        </form>
      </details>
    </>
  );
}

function TeachersTab({ config }: { config: PortalConfig }) {
  return (
    <>
      <section className="panel">
        <h2>Add a teacher · إضافة معلم</h2>
        <form method="post" action="/api/admin" className="p-form">
          <input type="hidden" name="action" value="teacher.create" />
          <div className="p-row">
            <div className="p-field">
              <label>Full name · الاسم الكامل</label>
              <input className="p-input" name="name" required />
            </div>
            <div className="p-field">
              <label>Username · اسم المستخدم</label>
              <input
                className="p-input"
                name="username"
                required
                autoComplete="off"
                spellCheck={false}
                placeholder="e.g. ustaz1"
              />
            </div>
            <div className="p-field">
              <label>Password (6+ characters) · كلمة المرور</label>
              <input className="p-input" name="password" required minLength={6} autoComplete="off" />
            </div>
          </div>
          <div className="p-fieldset">
            <p className="p-legend">Classes this teacher can edit · الصفوف المتاحة للمعلم</p>
            <ClassChecks classes={config.classes} selected={[]} />
          </div>
          <div>
            <button className="btn btn-primary btn-sm" type="submit">
              Add teacher · إضافة
            </button>
          </div>
        </form>
      </section>

      <h2 className="section-title">Teachers · المعلمون</h2>
      {config.teachers.length === 0 && (
        <p className="p-sub">No teachers have been added yet. · لم تتم إضافة أي معلم بعد.</p>
      )}

      {config.teachers.map((teacher) => (
        <article className="class-card" key={teacher.id}>
          <form method="post" action="/api/admin">
            <input type="hidden" name="action" value="teacher.update" />
            <input type="hidden" name="teacherId" value={teacher.id} />
            <div className="p-row">
              <div className="p-field">
                <label>Full name · الاسم الكامل</label>
                <input className="p-input" name="name" defaultValue={teacher.name} required />
              </div>
              <div className="p-field">
                <label>Username · اسم المستخدم</label>
                <input className="p-input" value={teacher.username} readOnly />
              </div>
            </div>
            <div className="p-fieldset">
              <p className="p-legend">Classes · الصفوف</p>
              <ClassChecks classes={config.classes} selected={teacher.classes} />
            </div>
            <button className="btn btn-primary btn-sm" type="submit">
              Save teacher · حفظ
            </button>
          </form>
          <form method="post" action="/api/admin" className="reset-form">
            <input type="hidden" name="action" value="teacher.password" />
            <input type="hidden" name="teacherId" value={teacher.id} />
            <div className="p-field">
              <label>Reset password for {teacher.username} · تصفير كلمة المرور</label>
              <input
                className="p-input"
                name="password"
                minLength={6}
                required
                autoComplete="off"
                placeholder="New password (6+) · كلمة مرور جديدة"
              />
            </div>
            <div className="p-field">
              <label>Repeat the new password · أعد كلمة المرور</label>
              <input
                className="p-input"
                name="confirm"
                minLength={6}
                required
                autoComplete="off"
                placeholder="Repeat · إعادة"
              />
            </div>
            <button className="btn btn-ghost btn-sm" type="submit">
              Reset password · تصفير
            </button>
          </form>
          <form method="post" action="/api/admin" className="delete-form">
            <input type="hidden" name="action" value="teacher.delete" />
            <input type="hidden" name="teacherId" value={teacher.id} />
            <button className="btn btn-ghost btn-sm" type="submit">
              Remove teacher · حذف المعلم
            </button>
          </form>
        </article>
      ))}
    </>
  );
}

function SettingsTab({ config, adminUser }: { config: PortalConfig; adminUser: string }) {
  return (
    <>
    <section className="panel">
      <h2>School settings · إعدادات المدرسة</h2>
      <form method="post" action="/api/admin" className="p-form">
        <input type="hidden" name="action" value="settings.save" />
        <div className="p-row">
          <div className="p-field">
            <label>Number of times school opened · عدد مرات فتح المدرسة</label>
            <input
              className="p-input"
              name="schoolOpened"
              type="number"
              min={0}
              max={366}
              step={1}
              defaultValue={config.settings.schoolOpened ?? ""}
              placeholder="e.g. 122"
            />
          </div>
          <div className="p-field">
            <label>Next term resumes on · بداية الفصل القادم</label>
            <input
              className="p-input"
              name="nextTermBegins"
              type="date"
              defaultValue={config.settings.nextTermBegins ?? ""}
            />
          </div>
        </div>
        <p className="p-sub">
          School opened applies to every class and is used for the attendance percentage on
          every report card. Teachers enter times present for each student.
          <span className="ar inline-ar2" dir="rtl">
            عدد مرات فتح المدرسة يُستخدم لحساب نسبة الحضور في كشف النتيجة، ويُدخل المعلم عدد مرات
            حضور كل طالب.
          </span>
        </p>
        <div>
          <button className="btn btn-primary btn-sm" type="submit">
            Save settings · حفظ الإعدادات
          </button>
        </div>
      </form>
    </section>

    <section className="panel">
      <h2>Admin password · كلمة مرور المدير</h2>
      <p className="p-sub">
        Admin login name: <strong>{adminUser || "admin"}</strong>. Enter the current password, then
        the new one.
        <span className="ar inline-ar2" dir="rtl">
          أدخل كلمة المرور الحالية ثم كلمة المرور الجديدة.
        </span>
      </p>
      <form method="post" action="/api/admin" className="p-form">
        <input type="hidden" name="action" value="admin.password" />
        <div className="p-row">
          <div className="p-field">
            <label>Current password · كلمة المرور الحالية</label>
            <input className="p-input" name="current" type="password" required autoComplete="off" />
          </div>
          <div className="p-field">
            <label>New password (6+) · كلمة المرور الجديدة</label>
            <input
              className="p-input"
              name="password"
              type="password"
              minLength={6}
              required
              autoComplete="off"
            />
          </div>
          <div className="p-field">
            <label>Repeat the new password · أعد كلمة المرور</label>
            <input
              className="p-input"
              name="confirm"
              type="password"
              minLength={6}
              required
              autoComplete="off"
            />
          </div>
        </div>
        <div>
          <button className="btn btn-primary btn-sm" type="submit">
            Change password · تغيير كلمة المرور
          </button>
        </div>
      </form>
    </section>
    </>
  );
}

function SessionTab({
  config,
  sheet,
  tab,
  layout,
  confirmTab,
}: {
  config: PortalConfig;
  sheet: string[][];
  tab: string;
  layout: SheetLayout;
  confirmTab: string | null;
}) {
  const currentTab = config.settings.sheet ?? tab;
  const confirmEntry = confirmTab
    ? config.sessions.find((s) => s.tab === confirmTab) ?? null
    : null;
  const tokenIndex = layout.meta.token;
  const nameIndex = layout.meta.name;
  const admissionIndex = layout.meta.admissionNo;
  const classIndex = layout.meta.className;
  const termIndex = layout.meta.term;

  const terms = new Set<string>();
  const students: { row: number; name: string; admissionNo: string; className: string }[] = [];
  sheet.slice(1).forEach((row, index) => {
    const token = tokenIndex === undefined ? "" : String(row[tokenIndex] ?? "").trim();
    if (!token) return;
    if (termIndex !== undefined) {
      const term = String(row[termIndex] ?? "").trim();
      if (term) terms.add(term);
    }
    students.push({
      row: index + 2,
      name: nameIndex === undefined ? "" : String(row[nameIndex] ?? "").trim(),
      admissionNo: admissionIndex === undefined ? "" : String(row[admissionIndex] ?? "").trim(),
      className: classIndex === undefined ? "" : String(row[classIndex] ?? "").trim(),
    });
  });
  const nextTerm = nextTermName([...terms]);

  return (
    <>
      {confirmEntry && (
        <section className="panel danger-panel">
          <h2>Delete “{confirmEntry.name}”? · حذف هذا الفصل؟</h2>
          <p className="p-sub">
            This deletes the sheet tab <strong>{confirmEntry.tab}</strong> and every result in it,
            for all three terms. You cannot undo this. The students stay in your records only on
            paper.
            <span className="ar inline-ar2" dir="rtl">
              سيتم حذف ورقة الفصل {confirmEntry.tab} وكل النتائج فيها لجميع الفترات، ولا يمكن التراجع.
            </span>
          </p>
          <form method="post" action="/api/admin" className="confirm-form">
            <input type="hidden" name="action" value="session.delete" />
            <input type="hidden" name="sessionTab" value={confirmEntry.tab} />
            <input type="hidden" name="confirm" value={confirmEntry.tab} />
            <button className="btn btn-danger btn-sm" type="submit">
              Delete permanently · حذف نهائي
            </button>
            <Link className="btn btn-ghost btn-sm" href="/admin?tab=session">
              Cancel · إلغاء
            </Link>
          </form>
        </section>
      )}

      <section className="panel">
        <h2>Sessions · الفصول الدراسية</h2>
        <p className="p-sub">
          Every session is one sheet tab and has three terms: First Term, Second Term and Third
          Term. The current session is the one the result slip reads. The active term is where
          result entry starts.
          <span className="ar inline-ar2" dir="rtl">
            لكل فصل دراسي ورقة واحدة وثلاث فترات: الأولى والثانية والثالثة. الفترة النشطة هي التي يبدأ
            منها إدخال النتائج، والفصل الحالي هو الذي يقرأ منه كشف النتيجة.
          </span>
        </p>
        {config.sessions.map((session) => (
          <article className="class-card" key={session.tab}>
            <form method="post" action="/api/admin">
              <input type="hidden" name="action" value="session.update" />
              <input type="hidden" name="sessionTab" value={session.tab} />
              <div className="class-head">
                <h3>
                  {session.name}{" "}
                  <span className="muted">
                    · sheet: {session.tab}
                    {currentTab === session.tab ? " · current · الحالي" : ""}
                  </span>
                </h3>
                <div className="class-tools">
                  <button className="btn btn-primary btn-sm" type="submit">
                    Save · حفظ
                  </button>
                </div>
              </div>
              <div className="p-row">
                <div className="p-field">
                  <label>Session name (also the sheet name) · اسم الفصل والورقة</label>
                  <input className="p-input" name="name" defaultValue={session.name} required />
                </div>
                <div className="p-field">
                  <label>Active term · الفترة النشطة</label>
                  <select className="p-select" name="activeTerm" defaultValue={session.activeTerm}>
                    {TERMS.map((term) => (
                      <option key={term} value={term}>
                        {term}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </form>
            <div className="class-tools session-tools">
              {currentTab !== session.tab && (
                <form method="post" action="/api/admin">
                  <input type="hidden" name="action" value="session.activate" />
                  <input type="hidden" name="sessionTab" value={session.tab} />
                  <button className="btn btn-ghost btn-sm" type="submit">
                    Make current · اجعله الحالي
                  </button>
                </form>
              )}
              {currentTab === session.tab ? (
                <span className="p-sub danger-note">
                  Current session — make another session current before you delete it. · لا يمكن حذف
                  الفصل الحالي قبل جعل فصل آخر حالياً.
                </span>
              ) : (
                <Link
                  className="btn btn-ghost btn-sm btn-danger-ghost"
                  href={`/admin?tab=session&delete=${encodeURIComponent(session.tab)}`}
                >
                  Delete session · حذف الفصل
                </Link>
              )}
            </div>
          </article>
        ))}
      </section>

      <section className="panel">
        <h2>Session sheet · ورقة الفصل الدراسي</h2>
        <p className="p-sub">
          Current session sheet: <strong>{tab}</strong>. One sheet holds every term of a session.
          A new session gets a new sheet with the students you promote and the new students you
          add.
          <span className="ar inline-ar2" dir="rtl">
            كل فصل دراسي له ورقة واحدة تحتوي جميع الفترات، والورقة الحالية هي {tab}. الفصل الجديد
            يحصل على ورقة جديدة بالطلاب الذين ترقّيهم والطلاب الجدد.
          </span>
        </p>
      </section>

      <section className="panel">
        <h2>Start the next term · بدء الفترة القادمة</h2>
        {nextTerm ? (
          <>
            <p className="p-sub">
              Terms in this sheet: {[...terms].join(", ") || "none yet"}. Starting{" "}
              <strong>{nextTerm}</strong> copies every student into a new row for that term with
              empty marks.
              <span className="ar inline-ar2" dir="rtl">
                بدء الفترة القادمة ينسخ كل طالب إلى صف جديد في نفس الورقة بدرجات فارغة.
              </span>
            </p>
            <form method="post" action="/api/admin">
              <input type="hidden" name="action" value="term.start" />
              <button className="btn btn-primary btn-sm" type="submit">
                Start {nextTerm} · بدء الفترة
              </button>
            </form>
          </>
        ) : (
          <p className="p-sub">
            This sheet already has all three terms. · هذه الورقة تحتوي الفترات الثلاث بالفعل.
          </p>
        )}
      </section>

      <section className="panel">
        <h2>Create a new session · إنشاء فصل دراسي جديد</h2>
        <p className="p-sub">
          Tick the students to promote and pick their new class. Add new students at the bottom.
          The new session sheet starts with First Term and empty marks. Promotion choices from
          teachers are already ticked.
          <span className="ar inline-ar2" dir="rtl">
            حدد الطلاب المرقّين وصفوفهم الجديدة، وأضف الطلاب الجدد. تُنشأ ورقة جديدة للفصل الدراسي
            تبدأ بالفترة الأولى ودرجات فارغة.
          </span>
        </p>
        <form method="post" action="/api/admin" className="p-form">
          <input type="hidden" name="action" value="session.create" />
          <div className="p-row">
            <div className="p-field">
              <label>Session name · اسم الفصل الدراسي</label>
              <input className="p-input" name="name" required placeholder="e.g. 2027/2028" />
            </div>
          </div>
          <div className="table-wrap">
            <table className="p-table">
              <thead>
                <tr>
                  <th>Promote · ترقية</th>
                  <th>Student · الطالب</th>
                  <th>Admission no.</th>
                  <th>Now in · الصف الحالي</th>
                  <th>New class · الصف الجديد</th>
                </tr>
              </thead>
              <tbody>
                {students.map((student) => {
                  const suggestion = config.promotions[`${tab}!${student.row}`] ?? "";
                  return (
                    <tr key={student.row}>
                      <td>
                        <input
                          type="checkbox"
                          name="promote"
                          value={student.row}
                          defaultChecked={Boolean(suggestion)}
                        />
                      </td>
                      <td>{student.name}</td>
                      <td>{student.admissionNo || "—"}</td>
                      <td>{student.className || "—"}</td>
                      <td>
                        <select
                          className="p-select p-select-sm"
                          name={`class_${student.row}`}
                          defaultValue={suggestion}
                        >
                          <option value="">Keep · إبقاء</option>
                          {config.classes.map((cls) => (
                            <option key={cls.key} value={cls.key}>
                              {cls.name}
                            </option>
                          ))}
                          <option value="graduate">Graduated · تخرج</option>
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="p-fieldset">
            <p className="p-legend">New students · طلاب جدد</p>
            {["1", "2", "3"].map((suffix) => (
              <div className="p-row" key={suffix}>
                <div className="p-field">
                  <label>Name · الاسم</label>
                  <input className="p-input" name={`ns_name_${suffix}`} />
                </div>
                <div className="p-field">
                  <label>Admission no. · رقم القيد</label>
                  <input className="p-input" name={`ns_adm_${suffix}`} />
                </div>
                <div className="p-field">
                  <label>Class · الصف</label>
                  <select
                    className="p-select"
                    name={`ns_class_${suffix}`}
                    defaultValue={config.classes[0]?.key ?? ""}
                  >
                    {config.classes.map((cls) => (
                      <option key={cls.key} value={cls.key}>
                        {cls.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ))}
          </div>
          <div>
            <button className="btn btn-primary btn-sm" type="submit">
              Create session sheet · إنشاء ورقة الفصل
            </button>
          </div>
        </form>
      </section>
    </>
  );
}

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; saved?: string; error?: string; delete?: string }>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const tab = ["classes", "teachers", "session", "settings"].includes(params.tab ?? "")
    ? (params.tab as string)
    : "classes";

  if (!bridgeConfigured() || !authConfigured()) {
    return (
      <Shell active={tab}>
        <SetupPanel />
      </Shell>
    );
  }

  let snapshot;
  try {
    snapshot = await readPortal(true);
  } catch {
    return (
      <Shell active={tab}>
        <Flash error="storage" />
      </Shell>
    );
  }

  let config = snapshot.config;
  if (!config) {
    config = seedConfig(snapshot.sheet);
    try {
      await saveConfig(config);
    } catch {
      return (
        <Shell active={tab}>
          <Flash error="storage" />
        </Shell>
      );
    }
  }

  if (ensureSessions(config, snapshot.tabs)) {
    try {
      await saveConfig(config);
    } catch {
      // The next save will try again.
    }
  }

  const layout = buildLayout(snapshot.sheet[0] ?? []);
  const adminUser = process.env.ADMIN_USERNAME?.trim() ?? "";
  const confirmTab = snapshot.tabs.includes(params.delete ?? "") ? (params.delete as string) : null;
  const classIndex = layout.meta.className;
  const studentCount = new Map<string, number>();
  if (classIndex !== undefined) {
    for (const row of snapshot.sheet.slice(1)) {
      const name = String(row[classIndex] ?? "").trim();
      if (!name) continue;
      const key = normalizeName(name);
      studentCount.set(key, (studentCount.get(key) ?? 0) + 1);
    }
  }

  return (
    <Shell active={tab}>
      <Flash saved={params.saved} error={params.error} />
      {tab === "classes" && <ClassesTab config={config} studentCount={studentCount} />}
      {tab === "teachers" && <TeachersTab config={config} />}
      {tab === "session" && (
        <SessionTab
          config={config}
          sheet={snapshot.sheet}
          tab={snapshot.tab}
          layout={layout}
          confirmTab={confirmTab}
        />
      )}
      {tab === "settings" && <SettingsTab config={config} adminUser={adminUser} />}
    </Shell>
  );
}
