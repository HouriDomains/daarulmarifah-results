import { gradeFor, type StudentResult } from "@/lib/sheet";
import { arabicSubject } from "@/lib/subjects";

const TERM_AR: Record<string, string> = {
  first: "امتحان الفترة الأولى",
  second: "امتحان الفترة الثانية",
  third: "امتحان الفترة الثالثة",
};

function termArabic(term: string): string {
  const key = term.trim().toLowerCase();
  const match = Object.keys(TERM_AR).find((t) => key.startsWith(t));
  return match ? TERM_AR[match] : "امتحان الفصل الدراسي";
}

/** "SS 2 A" → "SS", "JSS 1 B" → "JSS". */
function classStage(className?: string | null): { en: string; ar: string } {
  const normalized = (className ?? "").trim();

  if (/^(?:kg|nursery|nur|primary|pri|pry)(?:\s|\d|$)/i.test(normalized)) {
    return {
      en: "Nursery & Primary",
      ar: "المرحلة الحضان و الابتدائية",
    };
  }

  if (/^jss(?:\s|\d|$)/i.test(normalized)) {
    return {
      en: "JSS",
      ar: "المرحلة الإعدادية",
    };
  }

  return {
    en: "SS",
    ar: "المرحلة الثانوية",
  };
}


/** Times present ÷ times school opened, as a percent. Null when unknowable. */
function attendancePercent(opened: number | null, present: number | null): string {
  if (opened === null || present === null || opened <= 0) return "—";
  const pct = Math.min((present / opened) * 100, 100);
  return `${pct.toFixed(2)}%`;
}

/** "2027-01-12" → "12 Jan 2027". */
function formatResumeDay(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export default function ResultSlip({
  result,
  stage: stageOverride,
  nextTermBegins,
}: {
  result: StudentResult;
  stage?: { en: string; ar: string };
  nextTermBegins?: string | null;
}) {
  const hasSplit = result.subjects.some((s) => s.ca !== null || s.exam !== null);
  const lowest = Math.min(...result.subjects.map((s) => s.total));
  const stage = stageOverride ?? classStage(result.className);

  return (
    <article className="slip">
      <header className="slip-head">
        <img
          className="slip-logo"
          src="/logo.webp"
          alt="Darul Ma'rifah Academy crest"
          width={92}
          height={92}
        />
        <div className="slip-titles">
          <p className="ar slip-ar-name">أكاديمية دار المعرفة القرآنية</p>
          <h3>DARU&apos;L-MA&apos;RIFAH ACADEMY</h3>
          <p className="slip-address">
            Abiola Ajani Street, Mountain View Estate, Sobi Road, Ilorin
          </p>
          <p className="slip-exam">
            <span className="stage">{stage.en} CLASS</span>
            <span className="sep">—</span>
            <span className="ar">{termArabic(result.term)}</span>
            <span className="sep">|</span>
            <span>{result.term} Examination</span>
            <span className="sep">|</span>
            <span className="ar">{stage.ar}</span>
          </p>
        </div>
        <div className="slip-badge">
          Session · العام الدراسي
          <strong>{result.session}</strong>
        </div>
      </header>

      <div className="slip-titles-row">
        <span className="doc-title">Student Result Sheet</span>
        <span className="ar doc-title-ar">كشف نتيجة الطالب</span>
      </div>

      <div className="meta-grid">
        <div className="meta-item">
          <span className="label">Student / اسم الطالب</span>
          <span className="value">{result.name}</span>
        </div>
        <div className="meta-item">
          <span className="label">Admission no. / رقم القيد</span>
          <span className="value">{result.admissionNo}</span>
        </div>
        <div className="meta-item">
          <span className="label">Class / الصف</span>
          <span className="value">{result.className}</span>
        </div>
        <div className="meta-item">
          <span className="label">Term / الفصل الدراسي</span>
          <span className="value">{result.term}</span>
        </div>
      </div>

      <table className="marks">
        <thead>
          <tr>
            <th>
              Subject <span className="ar th-ar">المادة</span>
            </th>
            {hasSplit && (
              <th className="num">
                CA (40) <span className="ar th-ar">أعمال السنة</span>
              </th>
            )}
            {hasSplit && (
              <th className="num">
                Exam (60) <span className="ar th-ar">الامتحان</span>
              </th>
            )}
            <th className="num">
              Total (100) <span className="ar th-ar">المجموع</span>
            </th>
            <th className="num">
              Grade <span className="ar th-ar">التقدير</span>
            </th>
            <th>
              Remark <span className="ar th-ar">الملاحظة</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {result.subjects.map((subject) => {
            const graded = gradeFor(subject.total);
            const arabic = arabicSubject(subject.subject);
            return (
              <tr key={subject.subject}>
                <td className="c-subj">
                  <span className="subj-en">{subject.subject}</span>
                  {arabic && <span className="ar subj-ar">{arabic}</span>}
                </td>
                {hasSplit && (
                  <td className="num c-ca" data-label="CA">
                    {subject.ca === null ? "—" : subject.ca}
                  </td>
                )}
                {hasSplit && (
                  <td className="num c-exam" data-label="Exam">
                    {subject.exam === null ? "—" : subject.exam}
                  </td>
                )}
                <td className="num c-total" data-label="Total">
                  <strong>{subject.total}</strong>
                </td>
                <td className="num c-grade" data-label="Grade">
                  <span className={`grade-pill${subject.total === lowest ? " low" : ""}`}>
                    {graded.grade}
                  </span>
                </td>
                <td className="c-remark">
                  {graded.remark}
                  <span className="ar subj-ar">{graded.remarkAr}</span>
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={hasSplit ? 3 : 1} className="c-subj">
              Grand total <span className="ar">المجموع الكلي</span>
            </td>
            <td className="num c-total" data-label="Total">
              {result.total}
            </td>
            <td className="num c-grade" data-label="Grade">
              {result.grade}
            </td>
            <td className="c-remark">
              {result.remark}
              <span className="ar subj-ar">{result.remarkAr}</span>
            </td>
          </tr>
        </tfoot>
      </table>

      <div className="summary">
        <div className="box">
          <div className="k">Subjects offered · عدد المواد</div>
          <div className="v">{result.subjects.length}</div>
        </div>
        <div className="box">
          <div className="k">Total score · مجموع الدرجات</div>
          <div className="v">{result.total}</div>
        </div>
        <div className="box">
          <div className="k">Average · المتوسط</div>
          <div className="v">{result.average.toFixed(2)}%</div>
        </div>
        <div className="box">
          <div className="k">Overall grade · التقدير العام</div>
          <div className="v">{result.grade}</div>
        </div>
      </div>

      <div className="summary summary-attendance">
        <div className="box">
          <div className="k">School opened · مرات فتح المدرسة</div>
          <div className="v">{result.schoolOpened === null ? "—" : result.schoolOpened}</div>
        </div>
        <div className="box">
          <div className="k">Times present · مرات الحضور</div>
          <div className="v">{result.timesPresent === null ? "—" : result.timesPresent}</div>
        </div>
        <div className="box">
          <div className="k">Attendance · نسبة الحضور</div>
          <div className="v">
            {attendancePercent(result.schoolOpened, result.timesPresent)}
          </div>
        </div>
        <div className="box">
          <div className="k">Next term begins · بداية الفصل القادم</div>
          <div className="v">{formatResumeDay(nextTermBegins)}</div>
        </div>
      </div>

      <div className="remarks">
        <div>
          <div className="k">Class teacher&apos;s remark · ملاحظة المعلم</div>
          <p>{result.teacherRemark}</p>
          <p className="ar remark-ar">{result.teacherRemarkAr}</p>
        </div>
        <div>
          <div className="k">Principal&apos;s remark · ملاحظة المدير</div>
          <p>{result.principalRemark}</p>
          <p className="ar remark-ar">{result.principalRemarkAr}</p>
        </div>
      </div>

      <p className="slip-motto">
        <span className="ar">التميز الأكاديمي والمستوى الأخلاقي</span> · Academic Excellence
        and Moral Standard
      </p>

      <div className="signatures">
        <div>Class Teacher · المعلم</div>
        <div>Principal · المدير</div>
        <div>School Stamp · ختم المدرسة</div>
      </div>

      <p className="slip-foot">
        Generated from the school records on{" "}
        {new Date().toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "long",
          year: "numeric",
        })}{" "}
        · تم الإنشاء من سجلات المدرسة · Darul Ma&apos;rifah Academy
      </p>
    </article>
  );
}
