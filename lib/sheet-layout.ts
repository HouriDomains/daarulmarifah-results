/** Reads the school result sheet header row into named meta columns and subject columns. */

export type MetaField =
  | "token"
  | "name"
  | "admissionNo"
  | "className"
  | "session"
  | "term"
  | "schoolOpened"
  | "timesPresent"
  | "teacherRemark"
  | "teacherRemarkAr"
  | "principalRemark"
  | "principalRemarkAr";

export const META_KEYS: Record<MetaField, string[]> = {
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

const KEY_TO_FIELD: Record<string, MetaField> = {};
for (const [field, aliases] of Object.entries(META_KEYS) as [MetaField, string[]][]) {
  for (const alias of aliases) KEY_TO_FIELD[alias] = field;
}

/** Lower-case key that keeps Arabic letters, so "صرف" and "Qur'an" both get a stable key. */
export function normalizeKey(header: string): string {
  return header.toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]/g, "");
}

export function normalizeName(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function titleCase(value: string): string {
  return value
    .trim()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/(^|[\s])([a-z])/g, (_m, lead: string, letter: string) => lead + letter.toUpperCase());
}

/** Header pairs that name one subject in two ways ("Khattu(writing)CA" + "Khattu Exam"). */
const SUBJECT_KEY_ALIASES: Record<string, string> = { khattuwriting: "khattu" };

/** "Khattu(writing)CA" and "Khattu Exam" both split into the base "Khattu(writing)". */
function parseSubjectHeader(header: string): { subject: string; part: "ca" | "exam" } | null {
  const split = header.match(/^(.*?)[\s_.\-]*(ca|exam|test)$/i);
  if (!split) return null;
  const subject = titleCase(split[1]);
  if (!subject) return null;
  return { subject, part: split[2].toLowerCase() === "exam" ? "exam" : "ca" };
}

export type SubjectSlot = {
  key: string;
  subject: string;
  ca?: number;
  exam?: number;
  total?: number;
};

export type SheetLayout = {
  meta: Partial<Record<MetaField, number>>;
  subjects: SubjectSlot[];
};

export function buildLayout(headerRow: string[]): SheetLayout {
  const meta: Partial<Record<MetaField, number>> = {};
  const columns: { index: number; subject: string; part: "ca" | "exam" | "total" }[] = [];

  (headerRow ?? []).forEach((rawHeader, index) => {
    const header = String(rawHeader ?? "").trim();
    if (!header) return;
    const field = KEY_TO_FIELD[normalizeKey(header)];
    if (field) {
      if (meta[field] === undefined) meta[field] = index;
      return;
    }
    const parsed = parseSubjectHeader(header);
    if (parsed) {
      columns.push({ index, subject: parsed.subject, part: parsed.part });
    } else {
      columns.push({ index, subject: titleCase(header), part: "total" });
    }
  });

  const grouped = new Map<string, SubjectSlot>();
  for (const column of columns) {
    const key = normalizeKey(column.subject) || column.subject;
    const canonical = SUBJECT_KEY_ALIASES[key] ?? key;
    const slot = grouped.get(canonical) ?? { key: canonical, subject: column.subject };
    if (slot[column.part] === undefined) slot[column.part] = column.index;
    grouped.set(canonical, slot);
  }

  return { meta, subjects: [...grouped.values()] };
}

/** 0-based column index → sheet letter (0 → A, 26 → AA). */
export function columnLetter(index: number): string {
  let n = index + 1;
  let out = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}
