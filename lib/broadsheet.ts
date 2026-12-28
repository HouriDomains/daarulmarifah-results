import { gradeFor, toNumber } from "./sheet";
import { buildLayout, normalizeName, type SubjectSlot } from "./sheet-layout";

export type BroadsheetSubject = {
  key: string;
  name: string;
};

export type BroadsheetStudent = {
  /** Row number in the sheet (header is row 1). */
  row: number;
  name: string;
  admissionNo: string;
  /** Total per subject, aligned with Broadsheet.subjects. Null = no mark for that subject. */
  totals: (number | null)[];
  total: number;
  average: number | null;
  grade: string;
};

export type Broadsheet = {
  subjects: BroadsheetSubject[];
  students: BroadsheetStudent[];
};

/** Subject total from one row, with the same rules as the result slip. */
function subjectTotal(row: string[], slot: SubjectSlot): number | null {
  const ca = slot.ca !== undefined ? toNumber(row[slot.ca] ?? "") : null;
  const exam = slot.exam !== undefined ? toNumber(row[slot.exam] ?? "") : null;
  let total = slot.total !== undefined ? toNumber(row[slot.total] ?? "") : null;
  if (ca === null && exam === null && total === null) return null;
  if (total === null) {
    const emptyCa = ca === null || ca === 0;
    const emptyExam = exam === null || exam === 0;
    if (emptyCa && emptyExam) return null;
    total = (ca ?? 0) + (exam ?? 0);
  }
  // A subject is marked out of 100 (CA 40 + Exam 60).
  return Math.min(total, 100);
}

/**
 * One class and one term: every student row with its subject totals, total,
 * average and overall grade. `visibleKeys` is the class subject list; null shows all.
 */
export function buildBroadsheet(
  sheet: string[][],
  className: string,
  classKey: string,
  term: string,
  visibleKeys: Set<string> | null
): Broadsheet {
  const layout = buildLayout(sheet[0] ?? []);
  const slots = layout.subjects.filter(
    (slot) =>
      (slot.ca !== undefined || slot.exam !== undefined || slot.total !== undefined) &&
      (!visibleKeys || visibleKeys.has(slot.key))
  );
  const subjects: BroadsheetSubject[] = slots.map((slot) => ({
    key: slot.key,
    name: slot.subject,
  }));

  const classIndex = layout.meta.className;
  const nameIndex = layout.meta.name;
  const admissionIndex = layout.meta.admissionNo;
  const termIndex = layout.meta.term;
  const tokenIndex = layout.meta.token;
  const wantedName = normalizeName(className);
  const wantedTerm = term.trim().toLowerCase();

  const students: BroadsheetStudent[] = [];
  if (classIndex === undefined) return { subjects, students };

  sheet.slice(1).forEach((row, index) => {
    if (tokenIndex !== undefined && String(row[tokenIndex] ?? "").trim() === "") return;
    const rowClass = normalizeName(row[classIndex] ?? "");
    if (rowClass !== classKey && rowClass !== wantedName) return;
    if (wantedTerm) {
      const rowTerm = termIndex === undefined ? "" : String(row[termIndex] ?? "").trim().toLowerCase();
      if (rowTerm !== wantedTerm) return;
    }
    const name = nameIndex === undefined ? "" : String(row[nameIndex] ?? "").trim();
    if (!name) return;

    const totals = slots.map((slot) => subjectTotal(row, slot));
    const marked = totals.filter((value): value is number => value !== null);
    const sum = marked.reduce((acc, value) => acc + value, 0);
    const average = marked.length > 0 ? Math.round((sum / marked.length) * 100) / 100 : null;

    students.push({
      row: index + 2,
      name,
      admissionNo:
        admissionIndex === undefined ? "" : String(row[admissionIndex] ?? "").trim(),
      totals,
      total: Math.round(sum * 100) / 100,
      average,
      grade: average === null ? "—" : gradeFor(average).grade,
    });
  });

  return { subjects, students };
}
