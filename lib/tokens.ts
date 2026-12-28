import { buildLayout, normalizeName } from "./sheet-layout";
import { normalizeToken } from "./sheet";

export type TokenRow = {
  /** Session name as the school writes it. */
  session: string;
  /** Sheet tab the row came from. */
  tab: string;
  token: string;
  name: string;
  admissionNo: string;
  className: string;
  /** Row number in the sheet (header is row 1). */
  row: number;
};

/**
 * Collects one row per student token from every session sheet.
 * A student with several term rows in one sheet is listed once.
 */
export function collectTokens(
  sheets: { tab: string; name: string; values: string[][] }[]
): TokenRow[] {
  const rows: TokenRow[] = [];
  for (const sheet of sheets) {
    const layout = buildLayout(sheet.values[0] ?? []);
    const tokenIndex = layout.meta.token;
    if (tokenIndex === undefined) continue;
    const nameIndex = layout.meta.name;
    const admissionIndex = layout.meta.admissionNo;
    const classIndex = layout.meta.className;

    const seen = new Set<string>();
    const found: TokenRow[] = [];
    sheet.values.slice(1).forEach((row, index) => {
      const token = String(row[tokenIndex] ?? "").trim();
      if (!token) return;
      const key = normalizeToken(token);
      if (seen.has(key)) return;
      seen.add(key);
      found.push({
        session: sheet.name,
        tab: sheet.tab,
        token,
        name: nameIndex === undefined ? "" : String(row[nameIndex] ?? "").trim(),
        admissionNo:
          admissionIndex === undefined ? "" : String(row[admissionIndex] ?? "").trim(),
        className: classIndex === undefined ? "" : String(row[classIndex] ?? "").trim(),
        row: index + 2,
      });
    });

    found.sort(
      (a, b) =>
        normalizeName(a.className).localeCompare(normalizeName(b.className)) ||
        a.name.localeCompare(b.name) ||
        a.token.localeCompare(b.token)
    );
    rows.push(...found);
  }
  return rows;
}

/** CSV field with quotes when the value holds a comma, a quote or a new line. */
export function csvField(value: string): string {
  const text = String(value ?? "");
  if (/[",\r\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function tokensToCsv(rows: TokenRow[]): string {
  const header = ["Session", "Class", "Admission No", "Student Name", "Token"];
  const lines = [header.map(csvField).join(",")];
  for (const row of rows) {
    lines.push(
      [row.session, row.className, row.admissionNo, row.name, row.token].map(csvField).join(",")
    );
  }
  // A byte-order mark lets Excel read the Arabic names correctly.
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}
