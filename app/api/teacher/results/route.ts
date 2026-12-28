import { getSession } from "@/lib/auth";
import { redirectTo } from "@/lib/http";
import {
  bridgeConfigured,
  readSheet,
  readConfig,
  saveConfig,
  updateSheetCells,
} from "@/lib/bridge";
import { mergeSheetSubjects, normalizeName } from "@/lib/portal";
import { buildLayout, columnLetter } from "@/lib/sheet-layout";

/** "" → null (clear), a number 0..100, or "invalid". */
function parseMark(raw: FormDataEntryValue | null): number | null | "invalid" {
  const text = String(raw ?? "").trim();
  if (text === "") return null;
  const value = Number(text);
  if (!Number.isFinite(value) || value < 0 || value > 100) return "invalid";
  return Math.round(value * 100) / 100;
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return redirectTo("/login");

  const form = await request.formData();
  const classKey = String(form.get("classKey") ?? "");
  const sheet = String(form.get("sheet") ?? "").trim();
  const term = String(form.get("term") ?? "").trim();
  const row = Number(form.get("row") ?? 0);
  const back = (key: "saved" | "error", value: string) => {
    const query = new URLSearchParams();
    if (sheet) query.set("sheet", sheet);
    query.set("class", classKey);
    if (term) query.set("term", term);
    query.set("student", String(row));
    query.set(key, value);
    return redirectTo(`/teacher?${query.toString()}`);
  };

  if (!bridgeConfigured()) return redirectTo("/teacher?error=storage");
  if (!Number.isInteger(row) || row < 2) return back("error", "student");

  try {
    const config = await readConfig(true);
    const isAdmin = session.role === "admin";
    const teacher = config && !isAdmin ? config.teachers.find((t) => t.id === session.id) : null;
    if (!config || (!isAdmin && !teacher)) return back("error", "account");

    const cls = config.classes.find((c) => c.key === classKey);
    const allowedKeys = isAdmin ? config.classes.map((c) => c.key) : teacher!.classes;
    if (!cls || !allowedKeys.includes(classKey)) return back("error", "class");

    const wantedSheet = sheet || config.settings.sheet || "";
    const { values, tab } = await readSheet(wantedSheet, true);
    if (wantedSheet && tab !== wantedSheet) return back("error", "student");
    if (config) mergeSheetSubjects(config, values);

    const layout = buildLayout(values[0] ?? []);
    const sheetRow = values[row - 1];
    const classIndex = layout.meta.className;
    if (
      !sheetRow ||
      classIndex === undefined ||
      normalizeName(sheetRow[classIndex] ?? "") !== classKey
    ) {
      return back("error", "student");
    }
    const rowTerm = layout.meta.term === undefined ? "" : String(sheetRow[layout.meta.term] ?? "").trim();
    if (term && rowTerm.toLowerCase() !== term.toLowerCase()) return back("error", "student");

    const slots = new Map(
      layout.subjects
        .filter((s) => s.ca !== undefined || s.exam !== undefined)
        .map((s) => [s.key, s])
    );
    const visible = new Set(cls.subjects);
    const updates: { a1: string; value: string }[] = [];

    for (const key of visible) {
      const slot = slots.get(key);
      if (!slot) continue;
      if (slot.ca !== undefined) {
        const ca = parseMark(form.get(`ca:${key}`));
        if (ca === "invalid") return back("error", "mark");
        updates.push({
          a1: `${columnLetter(slot.ca)}${row}`,
          value: ca === null ? "" : String(ca),
        });
      }
      if (slot.exam !== undefined) {
        const exam = parseMark(form.get(`exam:${key}`));
        if (exam === "invalid") return back("error", "mark");
        updates.push({
          a1: `${columnLetter(slot.exam)}${row}`,
          value: exam === null ? "" : String(exam),
        });
      }
    }

    const presentRaw = String(form.get("timesPresent") ?? "").trim();
    let present: number | null = null;
    if (presentRaw !== "") {
      const value = Number(presentRaw);
      if (!Number.isFinite(value) || value < 0 || value > 366) {
        return back("error", "present");
      }
      present = Math.round(value);
    }
    if (layout.meta.timesPresent !== undefined) {
      updates.push({
        a1: `${columnLetter(layout.meta.timesPresent)}${row}`,
        value: present === null ? "" : String(present),
      });
    }

    await updateSheetCells(tab, updates);

    // Next-session promotion choice for this student row.
    const promoteRaw = form.get("promote");
    if (promoteRaw !== null) {
      const promote = String(promoteRaw).trim();
      const key = `${tab}!${row}`;
      const allowed = promote === "" || promote === "graduate" || config.classes.some((c) => c.key === promote);
      if (allowed) {
        if (promote === "") delete config.promotions[key];
        else config.promotions[key] = promote;
        await saveConfig(config);
      }
    }

    return back("saved", "result");
  } catch {
    return back("error", "storage");
  }
}
