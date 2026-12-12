import { DEMO_CSV } from "./demo";

export type SubjectScore = {
  subject: string;
  ca: number | null;
  exam: number | null;
  total: number;
};

export type StudentResult = {
  name: string;
  admissionNo: string;
  className: string;
  session: string;
  term: string;
  subjects: SubjectScore[];
  schoolOpened: number | null;
  timesPresent: number | null;
  total: number;
  average: number;
  grade: string;
  remark: string;
  remarkAr: string;
  teacherRemark: string;
  teacherRemarkAr: string;
  principalRemark: string;
  principalRemarkAr: string;
};

type Row = Record<string, string>;
type TokenStudentResult = StudentResult & { token: string };

const META_KEYS: Record<string, string[]> = {
  token: ["token", "resulttoken", "resultcode", "code", "pin"],
  name: ["name", "studentname", "fullname", "student"],
  admissionNo: [
    "admissionno",
    "admissionnumber",
    "admno",
    "regno",
    "registrationnumber",
    "studentid",
    "regnumber",
  ],
  className: ["class", "classname", "level", "form"],
  session: ["session", "academicsession", "year"],
  term: ["term", "semester", "period"],
  schoolOpened: [
    "schoolopened",
    "numberoftimesschoolopened",
    "timeschoolopened",
    "schoolopendays",
    "daysschoolopened",
    "termdays",
  ],
  timesPresent: [
    "timespresent",
    "numberoftimespresent",
    "numberoftimesattended",
    "timesattended",
    "dayspresent",
    "attendance",
  ],
  teacherRemark: ["teacherremark", "formteacherremark", "remark"],
  teacherRemarkAr: ["teacherremarkar", "remarkar"],
  principalRemark: ["principalremark", "headteacherremark", "headremark"],
  principalRemarkAr: ["principalremarkar", "headremarkar"],
};

const KEY_TO_FIELD: Record<string, keyof typeof META_KEYS> = {};
for (const [field, aliases] of Object.entries(META_KEYS)) {
  for (const alias of aliases) KEY_TO_FIELD[alias] = field as keyof typeof META_KEYS;
}

/** A small RFC-4180 style CSV parser (handles quoted cells, escaped quotes, CRLF). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (ch === "\r") {
      // ignore, handled by \n
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

function normalizeKey(header: string): string {
  return header.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function titleCase(value: string): string {
  return value
    .trim()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/(^|[\s])([a-z])/g, (_m, lead: string, letter: string) => lead + letter.toUpperCase());
}

export function toNumber(raw: string): number | null {
  if (raw === undefined || raw === null) return null;
  const cleaned = String(raw).replace(/[^0-9.\-]/g, "");
  if (cleaned.trim() === "" || cleaned === "-") return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}

export function gradeFor(total: number): { grade: string; remark: string; remarkAr: string } {
  if (total >= 75) return { grade: "A1", remark: "Excellent", remarkAr: "ممتاز" };
  if (total >= 70) return { grade: "B2", remark: "Very Good", remarkAr: "جيد جداً" };
  if (total >= 65) return { grade: "B3", remark: "Good", remarkAr: "جيد" };
  if (total >= 60) return { grade: "C4", remark: "Credit", remarkAr: "مقبول" };
  if (total >= 55) return { grade: "C5", remark: "Credit", remarkAr: "مقبول" };
  if (total >= 50) return { grade: "C6", remark: "Credit", remarkAr: "مقبول" };
  if (total >= 45) return { grade: "D7", remark: "Pass", remarkAr: "ناجح" };
  if (total >= 40) return { grade: "E8", remark: "Pass", remarkAr: "ناجح" };
  return { grade: "F9", remark: "Fail", remarkAr: "راسب" };
}

function remarkFor(average: number): { en: string; ar: string } {
  if (average >= 75)
    return {
      en: "An outstanding result. Keep up the excellent work.",
      ar: "نتيجة متميزة، واصل هذا الأداء الرائع.",
    };
  if (average >= 65)
    return {
      en: "A very good result. There is room to do even better.",
      ar: "نتيجة جيدة جداً، وهناك مجال لتحقيق الأفضل.",
    };
  if (average >= 50)
    return {
      en: "A good result. More effort will lift the average.",
      ar: "نتيجة جيدة، وزيادة الاجتهاد ترفع المعدل.",
    };
  if (average >= 40)
    return {
      en: "A fair result. Serious improvement is needed next term.",
      ar: "نتيجة متوسطة، وتحتاج إلى تحسين جدي في الفصل القادم.",
    };
  return {
    en: "The result is below expectation. Close attention and extra study are required.",
    ar: "النتيجة أقل من المتوقع، وتحتاج إلى متابعة واجتهاد أكبر.",
  };
}

/** Turns sheet rows into student results, tolerating either single-score or CA/Exam subject columns. */
export function rowsToResults(csv: string): TokenStudentResult[] {
  const table = parseCsv(csv);
  if (table.length < 2) return [];

  const headers = table[0].map((h) => h.trim());
  const metaIndex = new Map<string, number>();
  const subjectColumns: { index: number; subject: string; part: "ca" | "exam" | "total" }[] = [];

  headers.forEach((header, index) => {
    const key = normalizeKey(header);
    if (KEY_TO_FIELD[key]) {
      metaIndex.set(KEY_TO_FIELD[key], index);
      return;
    }
    if (!header) return;
    const split = header.match(/^(.*?)[\s_.\-]+(ca|exam|test)$/i);
    if (split) {
      const part = split[2].toLowerCase() === "exam" ? "exam" : "ca";
      subjectColumns.push({ index, subject: titleCase(split[1]), part });
    } else {
      subjectColumns.push({ index, subject: titleCase(header), part: "total" });
    }
  });

  const grouped = new Map<
    string,
    { ca?: { index: number }; exam?: { index: number }; total?: { index: number } }
  >();
  for (const col of subjectColumns) {
    const entry = grouped.get(col.subject) ?? {};
    entry[col.part] = { index: col.index };
    grouped.set(col.subject, entry);
  }

  const at = (raw: string[], field: string): string => {
    const index = metaIndex.get(field);
    const value = index === undefined ? "" : (raw[index] ?? "").trim();
    // A broken sheet formula shows up as "#ERROR!" / "#REF!"; use the fallback text then.
    return /^#/.test(value) ? "" : value;
  };

  const results: TokenStudentResult[] = [];
  for (const raw of table.slice(1)) {
    const token = at(raw, "token");
    if (!token) continue;

    const subjects: SubjectScore[] = [];
    for (const [subject, parts] of grouped) {
      const ca = parts.ca ? toNumber(raw[parts.ca.index] ?? "") : null;
      const exam = parts.exam ? toNumber(raw[parts.exam.index] ?? "") : null;
      let total = parts.total ? toNumber(raw[parts.total.index] ?? "") : null;
      if (total === null) {
        // A subject with no CA and no exam mark is not offered, so leave it out.
        const emptyCa = ca === null || ca === 0;
        const emptyExam = exam === null || exam === 0;
        if (emptyCa && emptyExam) continue;
        total = (ca ?? 0) + (exam ?? 0);
      }
      // A subject is marked out of 100 (CA 40 + Exam 60). Marks typed above that
      // limit are cut here, so no subject and no average can pass 100%.
      total = Math.min(total, 100);
      subjects.push({ subject, ca, exam, total });
    }

    if (subjects.length === 0) continue;

    const sum = subjects.reduce((acc, s) => acc + s.total, 0);
    const average = Math.round((sum / subjects.length) * 100) / 100;
    const overall = gradeFor(average);
    const generated = remarkFor(average);

    results.push({
      token,
      name: at(raw, "name") || "—",
      admissionNo: at(raw, "admissionNo") || "—",
      className: at(raw, "className") || "—",
      session: at(raw, "session") || "—",
      term: at(raw, "term") || "—",
      subjects,
      schoolOpened: toNumber(at(raw, "schoolOpened")),
      timesPresent: toNumber(at(raw, "timesPresent")),
      total: Math.round(sum * 100) / 100,
      average,
      grade: overall.grade,
      remark: overall.remark,
      remarkAr: overall.remarkAr,
      teacherRemark: at(raw, "teacherRemark") || generated.en,
      teacherRemarkAr: at(raw, "teacherRemarkAr") || generated.ar,
      principalRemark:
        at(raw, "principalRemark") || "Best wishes in your academic pursuit.",
      principalRemarkAr:
        at(raw, "principalRemarkAr") || "مع أطيب التمنيات بالتوفيق والنجاح.",
    });
  }

  return results;
}

export function normalizeToken(token: string): string {
  return token.trim().toLowerCase().replace(/\s+/g, "");
}

export function findResultByToken(csv: string, token: string): StudentResult | null {
  const wanted = normalizeToken(token);
  if (!wanted) return null;
  const match = rowsToResults(csv).find((r) => normalizeToken(r.token) === wanted);
  if (!match) return null;
  const { token: _token, ...rest } = match;
  return rest;
}

const CACHE_SECONDS = 60;

export async function fetchResultSheetCsv(): Promise<{ csv: string; demo: boolean }> {
  const sheetId = process.env.GOOGLE_SHEET_ID?.trim();
  const publishedUrl = process.env.GOOGLE_SHEET_CSV_URL?.trim();

  if (!sheetId && !publishedUrl) {
    return { csv: DEMO_CSV, demo: true };
  }

  let url: string;
  if (publishedUrl) {
    url = publishedUrl;
  } else if (sheetId!.startsWith("2PACX") || sheetId!.includes("/d/e/")) {
    const id = sheetId!.replace(/^.*?\/d\/e\//, "").replace(/\/.*$/, "");
    url = `https://docs.google.com/spreadsheets/d/e/${id}/pub?output=csv`;
  } else {
    const id = sheetId!.replace(/^.*?\/d\//, "").replace(/\/.*$/, "");
    const tab = process.env.GOOGLE_SHEET_TAB?.trim();
    url =
      `https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=out:csv` +
      (tab ? `&sheet=${encodeURIComponent(tab)}` : "");
  }

  const res = await fetch(url, {
    next: { revalidate: CACHE_SECONDS },
    headers: { "User-Agent": "ResultPortal/1.0" },
  });

  if (!res.ok) {
    throw new Error(
      `Google Sheet request failed (${res.status}). Check that the sheet is shared as "Anyone with the link" or published to the web.`
    );
  }

  const csv = await res.text();
  if (csv.trim().startsWith("<")) {
    throw new Error(
      "Google returned a web page instead of CSV. Publish the sheet to the web or share it with anyone who has the link."
    );
  }
  return { csv, demo: false };
}
