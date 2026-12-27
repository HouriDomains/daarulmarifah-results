"use client";

import { useState } from "react";
import { gradeFor } from "@/lib/sheet";

export type FormSubject = {
  key: string;
  name: string;
  nameAr: string;
  hasCa: boolean;
  hasExam: boolean;
  ca: string;
  exam: string;
};

function parsedMark(text: string): number | null {
  if (text.trim() === "") return null;
  const value = Number(text);
  if (!Number.isFinite(value) || value < 0) return null;
  return Math.min(value, 100);
}

export default function ResultForm({
  sheet,
  term,
  classKey,
  row,
  studentName,
  subjects,
  timesPresent,
  schoolOpened,
  promote,
  classes,
}: {
  sheet: string;
  term: string;
  classKey: string;
  row: number;
  studentName: string;
  subjects: FormSubject[];
  timesPresent: string;
  schoolOpened: number | null;
  promote: string;
  classes: { key: string; name: string }[];
}) {
  const [values, setValues] = useState<Record<string, { ca: string; exam: string }>>(() =>
    Object.fromEntries(subjects.map((s) => [s.key, { ca: s.ca, exam: s.exam }]))
  );
  const [present, setPresent] = useState(timesPresent);

  function update(key: string, part: "ca" | "exam", value: string) {
    setValues((previous) => ({
      ...previous,
      [key]: { ...previous[key], [part]: value },
    }));
  }

  const totals = subjects.map((subject) => {
    const value = values[subject.key];
    const ca = parsedMark(value.ca);
    const exam = parsedMark(value.exam);
    if (ca === null && exam === null) return null;
    return Math.min((ca ?? 0) + (exam ?? 0), 100);
  });
  const offered = totals.filter((total): total is number => total !== null);
  const average = offered.length
    ? Math.round((offered.reduce((a, b) => a + b, 0) / offered.length) * 100) / 100
    : null;

  const presentNumber = present.trim() === "" ? null : Number(present);
  const attendance =
    schoolOpened !== null && schoolOpened > 0 && presentNumber !== null && Number.isFinite(presentNumber)
      ? `${Math.min((presentNumber / schoolOpened) * 100, 100).toFixed(2)}%`
      : "—";

  return (
    <form method="post" action="/api/teacher/results" className="result-form">
      <input type="hidden" name="sheet" value={sheet} />
      <input type="hidden" name="term" value={term} />
      <input type="hidden" name="classKey" value={classKey} />
      <input type="hidden" name="row" value={row} />
      <h3 className="section-inline">
        {studentName} <span className="muted">· edit result</span>
      </h3>

      <div className="table-wrap">
        <table className="p-table marks-edit-table">
          <thead>
            <tr>
              <th>Subject · المادة</th>
              <th className="num">CA · أعمال السنة</th>
              <th className="num">Exam · الامتحان</th>
              <th className="num">Total · المجموع</th>
              <th className="num">Grade · التقدير</th>
            </tr>
          </thead>
          <tbody>
            {subjects.map((subject, index) => {
              const total = totals[index];
              return (
                <tr key={subject.key}>
                  <td>
                    <span>{subject.name}</span>
                    {subject.nameAr ? (
                      <span className="check-ar" dir="rtl">
                        {" "}
                        {subject.nameAr}
                      </span>
                    ) : null}
                  </td>
                  <td className="num">
                    {subject.hasCa ? (
                      <input
                        className="p-input mark-input"
                        name={`ca:${subject.key}`}
                        type="number"
                        min={0}
                        max={100}
                        step="any"
                        value={values[subject.key].ca}
                        onChange={(event) => update(subject.key, "ca", event.target.value)}
                        placeholder="—"
                        aria-label={`CA ${subject.name}`}
                      />
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                  <td className="num">
                    {subject.hasExam ? (
                      <input
                        className="p-input mark-input"
                        name={`exam:${subject.key}`}
                        type="number"
                        min={0}
                        max={100}
                        step="any"
                        value={values[subject.key].exam}
                        onChange={(event) => update(subject.key, "exam", event.target.value)}
                        placeholder="—"
                        aria-label={`Exam ${subject.name}`}
                      />
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                  <td className="num">{total === null ? "—" : total}</td>
                  <td className="num">{total === null ? "—" : gradeFor(total).grade}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="p-row attendance-edit">
        <div className="p-field">
          <label htmlFor="timesPresent">Times present · مرات الحضور</label>
          <input
            className="p-input"
            id="timesPresent"
            name="timesPresent"
            type="number"
            min={0}
            max={366}
            step={1}
            value={present}
            onChange={(event) => setPresent(event.target.value)}
            placeholder="—"
          />
        </div>
        <div className="p-field">
          <label>School opened · مرات فتح المدرسة</label>
          <div className="static-val">{schoolOpened === null ? "—" : schoolOpened}</div>
        </div>
        <div className="p-field">
          <label>Attendance · نسبة الحضور</label>
          <div className="static-val">{attendance}</div>
        </div>
        <div className="p-field">
          <label>Average · المتوسط</label>
          <div className="static-val">{average === null ? "—" : `${average.toFixed(2)}%`}</div>
        </div>
      </div>

      <div className="p-row attendance-edit">
        <div className="p-field">
          <label htmlFor="promote">Next session: promote to · الترقية للفصل القادم</label>
          <select className="p-select" id="promote" name="promote" defaultValue={promote}>
            <option value="">Keep in the same class · يبقى في نفس الصف</option>
            {classes.map((cls) => (
              <option key={cls.key} value={cls.key}>
                {cls.name}
              </option>
            ))}
            <option value="graduate">Graduated · تخرج</option>
          </select>
        </div>
      </div>

      <p className="hint">
        Leave a box empty to keep that mark out of the report card. The promotion choice is
        used when the admin creates the next session. · اترك الخانة فارغة لعدم إظهار العلامة.
      </p>
      <button className="btn btn-primary btn-sm" type="submit">
        Save result · حفظ النتيجة
      </button>
    </form>
  );
}
