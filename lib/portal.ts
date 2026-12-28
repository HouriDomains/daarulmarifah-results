import { arabicSubject } from "./subjects";
import { buildLayout, normalizeKey, normalizeName } from "./sheet-layout";

export type Stage = "SS" | "JSS" | "Primary" | "Nursery";
export const STAGES: Stage[] = ["SS", "JSS", "Primary", "Nursery"];
export const TERMS = ["First Term", "Second Term", "Third Term"];

export type SubjectDef = { key: string; name: string; nameAr: string };
export type ClassDef = { key: string; name: string; stage: Stage; subjects: string[] };
export type TeacherDef = {
  id: string;
  name: string;
  username: string;
  /** scrypt hash from lib/auth.ts */
  password: string;
  classes: string[];
};
export type PortalSettings = {
  schoolOpened: number | null;
  nextTermBegins: string | null;
  /** Tab name of the session the result slip and the portals use. Null = the tab in GOOGLE_SHEET_TAB. */
  sheet: string | null;
  /** Subject keys deleted by the admin. Their sheet columns stay, but they do not show again. */
  hiddenSubjects?: string[];
};
export type SessionDef = {
  /** Sheet tab that holds the session (one tab per session, all terms inside). */
  tab: string;
  /** Session name as the school writes it, e.g. "2027/2028". */
  name: string;
  /** Term result entry starts in (First Term, Second Term or Third Term). */
  activeTerm: string;
};
export type PortalConfig = {
  settings: PortalSettings;
  /** scrypt hash of the administrator password. Null = use ADMIN_PASSWORD from the environment. */
  adminPassword: string | null;
  subjects: SubjectDef[];
  classes: ClassDef[];
  teachers: TeacherDef[];
  /** Promotion choices for the next session, keyed "sheet tab!row". */
  promotions: Record<string, string>;
  sessions: SessionDef[];
};

export { normalizeKey, normalizeName };

/** "2027/2028" → "2027-2028" (Google Sheets tab names cannot hold / \\ ? * [ ] :). */
export function sheetTabName(sessionName: string): string {
  return sessionName.trim().replace(/[\\/?*\\[\\]:]/g, "-").replace(/\\s+/g, " ");
}

export function termRank(term: string): number {
  const key = term.trim().toLowerCase();
  if (key.startsWith("third")) return 3;
  if (key.startsWith("second")) return 2;
  if (key.startsWith("first")) return 1;
  return 0;
}

/** The term after the latest one already in the sheet, or null after the third term. */
export function nextTermName(terms: string[]): string | null {
  const latest = terms.reduce((max, term) => Math.max(max, termRank(term)), 0);
  if (latest >= TERMS.length) return null;
  return TERMS[latest];
}

/** Label pair used in the slip header for a class stage. */
export function stageLabel(stage: Stage): { en: string; ar: string } {
  if (stage === "JSS") return { en: "JSS", ar: "المرحلة الإعدادية" };
  if (stage === "Primary" || stage === "Nursery") {
    return { en: "Nursery & Primary", ar: "المرحلة الحضانة و الابتدائية" };
  }
  return { en: "SS", ar: "المرحلة الثانوية" };
}

/** Guesses the stage from a class name such as "JS1", "Nursery 2", "Primary 1" or "SS 2 A". */
export function guessStage(name: string): Stage {
  const value = normalizeName(name);
  if (/^(kg|nursery|nur|pre)/.test(value)) return "Nursery";
  if (/^(primary|pri|pry|basic)/.test(value)) return "Primary";
  if (/^jss?(?:\\s*\\d|\\s|$)/.test(value)) return "JSS";
  return "SS";
}

export function parseConfig(rows: string[][]): PortalConfig | null {
  if (!rows || rows.length === 0) return null;
  const map = new Map<string, string>();
  for (const row of rows) {
    const key = (row[0] ?? "").trim();
    const value = (row[1] ?? "").trim();
    if (key) map.set(key, value);
  }
  if (!map.has("settings") && !map.has("subjects") && !map.has("classes")) return null;

  const read = <T,>(key: string, fallback: T): T => {
    const raw = map.get(key);
    if (!raw) return fallback;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  };

  const storedSettings = read<Partial<PortalSettings>>("settings", {});
  const storedAdmin = read<{ password?: string | null }>("admin", {});
  return {
    adminPassword: storedAdmin.password ?? null,
    settings: {
      schoolOpened: storedSettings.schoolOpened ?? null,
      nextTermBegins: storedSettings.nextTermBegins ?? null,
      sheet: storedSettings.sheet ?? null,
      hiddenSubjects: Array.isArray(storedSettings.hiddenSubjects)
        ? storedSettings.hiddenSubjects.map(String).filter(Boolean)
        : [],
    },
    subjects: read<SubjectDef[]>("subjects", []),
    classes: read<ClassDef[]>("classes", []),
    teachers: read<TeacherDef[]>("teachers", []),
    promotions: read<Record<string, string>>("promotions", {}),
    sessions: read<SessionDef[]>("sessions", []),
  };
}

/** Adds any sheet tab that is not a session yet and drops sessions whose tab is gone. */
export function ensureSessions(config: PortalConfig, tabs: string[]): boolean {
  let changed = false;
  const known = new Set(config.sessions.map((s) => s.tab));
  for (const tab of tabs) {
    if (known.has(tab)) continue;
    config.sessions.push({ tab, name: tab, activeTerm: TERMS[0] });
    changed = true;
  }
  const existing = new Set(tabs);
  const kept = config.sessions.filter((s) => existing.has(s.tab));
  if (kept.length !== config.sessions.length) {
    config.sessions = kept;
    changed = true;
  }
  return changed;
}

export function serializeConfig(config: PortalConfig): string[][] {
  return [
    ["settings", JSON.stringify(config.settings)],
    ["admin", JSON.stringify({ password: config.adminPassword })],
    ["subjects", JSON.stringify(config.subjects)],
    ["classes", JSON.stringify(config.classes)],
    ["teachers", JSON.stringify(config.teachers)],
    ["promotions", JSON.stringify(config.promotions)],
    ["sessions", JSON.stringify(config.sessions)],
  ];
}

/** First-run setup: subjects, classes and stages come from the result sheet rows. */
export function seedConfig(sheet: string[][]): PortalConfig {
  const layout = buildLayout(sheet[0] ?? []);

  const subjects: SubjectDef[] = [];
  const seen = new Set<string>();
  for (const slot of layout.subjects) {
    if (slot.ca === undefined && slot.exam === undefined) continue;
    if (seen.has(slot.key)) continue;
    seen.add(slot.key);
    subjects.push({
      key: slot.key,
      name: slot.subject,
      nameAr: arabicSubject(slot.subject) ?? "",
    });
  }

  const classes: ClassDef[] = [];
  const classIndex = layout.meta.className;
  if (classIndex !== undefined) {
    const classSeen = new Set<string>();
    for (const row of sheet.slice(1)) {
      const name = String(row[classIndex] ?? "").trim();
      if (!name) continue;
      const key = normalizeName(name);
      if (classSeen.has(key)) continue;
      classSeen.add(key);
      classes.push({
        key,
        name,
        stage: guessStage(name),
        subjects: subjects.map((s) => s.key),
      });
    }
  }

  return {
    adminPassword: null,
    settings: { schoolOpened: null, nextTermBegins: null, sheet: null, hiddenSubjects: [] },
    subjects,
    classes,
    teachers: [],
    promotions: {},
    sessions: [],
  };
}

/**
 * Adds subjects that exist in the sheet but are missing from the config.
 * Each new subject also joins the classes that list all subjects, so it shows
 * on the teacher form and in the admin panels without extra setup.
 */
export function mergeSheetSubjects(config: PortalConfig, sheet: string[][]): PortalConfig {
  const layout = buildLayout(sheet[0] ?? []);
  const hidden = new Set(config.settings.hiddenSubjects ?? []);
  for (const slot of layout.subjects) {
    if (slot.ca === undefined && slot.exam === undefined) continue;
    if (hidden.has(slot.key)) continue;
    if (config.subjects.some((s) => s.key === slot.key)) continue;
    config.subjects.push({
      key: slot.key,
      name: slot.subject,
      nameAr: arabicSubject(slot.subject) ?? "",
    });
    for (const cls of config.classes) {
      if (!cls.subjects.includes(slot.key)) cls.subjects.push(slot.key);
    }
  }
  return config;
}

export function findClass(config: PortalConfig, className: string): ClassDef | null {
  const key = normalizeName(className);
  return config.classes.find((c) => c.key === key) ?? null;
}

/** Subject keys to show for a class, or null when every subject should show. */
export function visibleKeysForClass(config: PortalConfig, className: string): Set<string> | null {
  const cls = findClass(config, className);
  if (!cls || cls.subjects.length === 0) return null;
  return new Set(cls.subjects);
}

export function subjectArabic(config: PortalConfig, key: string, name: string): string {
  const def = config.subjects.find((s) => s.key === key);
  if (def?.nameAr) return def.nameAr;
  return arabicSubject(name) ?? "";
}
