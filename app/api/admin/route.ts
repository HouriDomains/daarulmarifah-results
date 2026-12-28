import { randomUUID } from "crypto";
import { getSession, hashPassword, safeEqual, verifyPassword } from "@/lib/auth";
import { redirectTo } from "@/lib/http";
import {
  BridgeError,
  appendSheetHeaders,
  appendSheetRows,
  bridgeConfigured,
  createSheet,
  deleteSheet,
  readPortal,
  readSheet,
  renameSheet,
  saveConfig,
  updateSheetCells,
} from "@/lib/bridge";
import {
  STAGES,
  TERMS,
  ensureSessions,
  normalizeKey,
  normalizeName,
  nextTermName,
  seedConfig,
  sheetTabName,
  termRank,
  type PortalConfig,
  type Stage,
} from "@/lib/portal";
import { buildLayout, columnLetter } from "@/lib/sheet-layout";
import { normalizeToken } from "@/lib/sheet";

function back(tab: string, key: "saved" | "error", value: string) {
  return redirectTo(`/admin?tab=${tab}&${key}=${encodeURIComponent(value)}`);
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session || session.role !== "admin") return redirectTo("/login");
  if (!bridgeConfigured()) return back("classes", "error", "no-bridge");

  const form = await request.formData();
  const action = String(form.get("action") ?? "");

  try {
    const portal = await readPortal(true);
    const config: PortalConfig = portal.config ?? seedConfig(portal.sheet);
    ensureSessions(config, portal.tabs);
    const layout = buildLayout(portal.sheet[0] ?? []);
    const sheetSubjectKeys = new Set(layout.subjects.map((s) => s.key));
    const knownSubjects = (values: FormDataEntryValue[]) =>
      values
        .map(String)
        .filter((key) => config.subjects.some((s) => s.key === key));

    switch (action) {
      case "class.create": {
        const name = String(form.get("name") ?? "").trim().replace(/\s+/g, " ");
        const stage = String(form.get("stage") ?? "") as Stage;
        const subjects = knownSubjects(form.getAll("subjects"));
        if (!name) return back("classes", "error", "class-name");
        if (!STAGES.includes(stage)) return back("classes", "error", "class-stage");
        if (subjects.length === 0) return back("classes", "error", "no-subjects");
        const key = normalizeKey(name);
        if (config.classes.some((c) => c.key === key)) {
          return back("classes", "error", "class-exists");
        }
        config.classes.push({ key, name, stage, subjects });
        await saveConfig(config);
        return back("classes", "saved", "class-created");
      }

      case "class.update": {
        const key = String(form.get("classKey") ?? "");
        const name = String(form.get("name") ?? "").trim().replace(/\s+/g, " ");
        const stage = String(form.get("stage") ?? "") as Stage;
        const subjects = knownSubjects(form.getAll("subjects"));
        const cls = config.classes.find((c) => c.key === key);
        if (!cls || !STAGES.includes(stage)) return back("classes", "error", "class-missing");
        if (!name) return back("classes", "error", "class-name");
        if (subjects.length === 0) return back("classes", "error", "no-subjects");
        const newKey = normalizeKey(name);
        if (!newKey) return back("classes", "error", "class-name");
        if (newKey !== cls.key) {
          if (config.classes.some((c) => c.key === newKey)) {
            return back("classes", "error", "class-exists");
          }
          const tabs = portal.tabs.length > 0 ? portal.tabs : [portal.tab];
          for (const tab of tabs) {
            const values = tab === portal.tab ? portal.sheet : (await readSheet(tab, true)).values;
            const lay = tab === portal.tab ? layout : buildLayout(values[0] ?? []);
            const classIndex = lay.meta.className;
            if (classIndex === undefined) continue;
            const updates: { a1: string; value: string }[] = [];
            values.slice(1).forEach((row, index) => {
              if (normalizeName(row[classIndex] ?? "") === cls.key) {
                updates.push({ a1: `${columnLetter(classIndex)}${index + 2}`, value: name });
              }
            });
            await updateSheetCells(tab, updates);
          }
          for (const teacher of config.teachers) {
            teacher.classes = teacher.classes.map((k) => (k === cls.key ? newKey : k));
          }
          for (const [promoKey, value] of Object.entries(config.promotions)) {
            if (value === cls.key) config.promotions[promoKey] = newKey;
          }
          cls.key = newKey;
        }
        cls.name = name;
        cls.stage = stage;
        cls.subjects = subjects;
        await saveConfig(config);
        return back("classes", "saved", "class-saved");
      }

      case "class.delete": {
        const key = String(form.get("classKey") ?? "");
        if (!config.classes.some((c) => c.key === key)) {
          return back("classes", "error", "class-missing");
        }
        config.classes = config.classes.filter((c) => c.key !== key);
        for (const teacher of config.teachers) {
          teacher.classes = teacher.classes.filter((k) => k !== key);
        }
        for (const [promoKey, value] of Object.entries(config.promotions)) {
          if (value === key) delete config.promotions[promoKey];
        }
        await saveConfig(config);
        return back("classes", "saved", "class-deleted");
      }

      case "subject.create": {
        const name = String(form.get("name") ?? "").trim().replace(/\s+/g, " ");
        const nameAr = String(form.get("nameAr") ?? "").trim();
        const classKey = String(form.get("classKey") ?? "").trim();
        const key = normalizeKey(name);
        const cls = config.classes.find((c) => c.key === classKey);
        if (!name || !key || /[\r\n,]/.test(name)) {
          return back("classes", "error", "subject-name");
        }
        if (!cls) return back("classes", "error", "subject-class");
        const hidden = config.settings.hiddenSubjects ?? [];
        const wasHidden = hidden.includes(key);
        const inSheet = sheetSubjectKeys.has(key);
        if (config.subjects.some((s) => s.key === key) || (inSheet && !wasHidden)) {
          return back("classes", "error", "subject-exists");
        }
        if (wasHidden) {
          config.settings = {
            ...config.settings,
            hiddenSubjects: hidden.filter((k) => k !== key),
          };
        }
        if (!inSheet) await appendSheetHeaders(portal.tab, [`${name} CA`, `${name} Exam`]);
        config.subjects.push({ key, name, nameAr });
        if (!cls.subjects.includes(key)) cls.subjects.push(key);
        await saveConfig(config);
        return back("classes", "saved", "subject-created");
      }

      case "subject.update": {
        const key = String(form.get("subjectKey") ?? "");
        const name = String(form.get("name") ?? "").trim().replace(/\s+/g, " ");
        const nameAr = String(form.get("nameAr") ?? "").trim();
        const subject = config.subjects.find((s) => s.key === key);
        if (!subject) return back("classes", "error", "subject-missing");
        const newKey = normalizeKey(name);
        if (!name || !newKey || /[\r\n,]/.test(name)) {
          return back("classes", "error", "subject-name");
        }
        if (newKey !== subject.key) {
          if (config.subjects.some((s) => s.key === newKey) || sheetSubjectKeys.has(newKey)) {
            return back("classes", "error", "subject-exists");
          }
        }
        if (name !== subject.name) {
          const tabs = portal.tabs.length > 0 ? portal.tabs : [portal.tab];
          for (const tab of tabs) {
            const values = tab === portal.tab ? portal.sheet : (await readSheet(tab, true)).values;
            const lay = tab === portal.tab ? layout : buildLayout(values[0] ?? []);
            const slot = lay.subjects.find((s) => s.key === subject.key);
            if (!slot) continue;
            const updates: { a1: string; value: string }[] = [];
            if (slot.ca !== undefined) {
              updates.push({ a1: `${columnLetter(slot.ca)}1`, value: `${name} CA` });
            }
            if (slot.exam !== undefined) {
              updates.push({ a1: `${columnLetter(slot.exam)}1`, value: `${name} Exam` });
            }
            if (slot.total !== undefined) {
              updates.push({ a1: `${columnLetter(slot.total)}1`, value: name });
            }
            await updateSheetCells(tab, updates);
          }
          if (newKey !== subject.key) {
            for (const cls of config.classes) {
              cls.subjects = cls.subjects.map((k) => (k === subject.key ? newKey : k));
            }
          }
          subject.key = newKey;
          subject.name = name;
        }
        subject.nameAr = nameAr;
        await saveConfig(config);
        return back("classes", "saved", "subject-saved");
      }

      case "subject.delete": {
        const key = String(form.get("subjectKey") ?? "");
        if (!config.subjects.some((s) => s.key === key)) {
          return back("classes", "error", "subject-missing");
        }
        config.subjects = config.subjects.filter((s) => s.key !== key);
        for (const cls of config.classes) {
          cls.subjects = cls.subjects.filter((k) => k !== key);
        }
        const hidden = new Set(config.settings.hiddenSubjects ?? []);
        hidden.add(key);
        config.settings = { ...config.settings, hiddenSubjects: [...hidden] };
        await saveConfig(config);
        return back("classes", "saved", "subject-deleted");
      }

      case "teacher.create": {
        const name = String(form.get("name") ?? "").trim();
        const username = String(form.get("username") ?? "").trim().toLowerCase();
        const password = String(form.get("password") ?? "");
        const classes = form
          .getAll("classes")
          .map(String)
          .filter((key) => config.classes.some((c) => c.key === key));
        if (!name) return back("teachers", "error", "teacher-name");
        if (!/^[a-z0-9._-]{3,}$/.test(username)) {
          return back("teachers", "error", "teacher-username");
        }
        if (password.length < 6) return back("teachers", "error", "teacher-password");
        if (classes.length === 0) return back("teachers", "error", "teacher-classes");
        if (config.teachers.some((t) => t.username === username)) {
          return back("teachers", "error", "teacher-exists");
        }
        config.teachers.push({
          id: randomUUID(),
          name,
          username,
          password: hashPassword(password),
          classes,
        });
        await saveConfig(config);
        return back("teachers", "saved", "teacher-created");
      }

      case "teacher.update": {
        const id = String(form.get("teacherId") ?? "");
        const name = String(form.get("name") ?? "").trim();
        const classes = form
          .getAll("classes")
          .map(String)
          .filter((key) => config.classes.some((c) => c.key === key));
        const teacher = config.teachers.find((t) => t.id === id);
        if (!teacher) return back("teachers", "error", "teacher-missing");
        if (!name) return back("teachers", "error", "teacher-name");
        if (classes.length === 0) return back("teachers", "error", "teacher-classes");
        teacher.name = name;
        teacher.classes = classes;
        await saveConfig(config);
        return back("teachers", "saved", "teacher-saved");
      }

      case "teacher.password": {
        const id = String(form.get("teacherId") ?? "");
        const password = String(form.get("password") ?? "");
        const confirm = String(form.get("confirm") ?? "");
        const teacher = config.teachers.find((t) => t.id === id);
        if (!teacher) return back("teachers", "error", "teacher-missing");
        if (password.length < 6) return back("teachers", "error", "teacher-password");
        if (password !== confirm) return back("teachers", "error", "password-mismatch");
        teacher.password = hashPassword(password);
        await saveConfig(config);
        return back("teachers", "saved", "teacher-password-reset");
      }

      case "admin.password": {
        const current = String(form.get("current") ?? "");
        const password = String(form.get("password") ?? "");
        const confirm = String(form.get("confirm") ?? "");
        const saved = config.adminPassword;
        const envPassword = process.env.ADMIN_PASSWORD ?? "";
        const ok = saved
          ? verifyPassword(current, saved)
          : Boolean(envPassword) && safeEqual(current, envPassword);
        if (!ok) return back("settings", "error", "admin-current");
        if (password.length < 6) return back("settings", "error", "admin-password");
        if (password !== confirm) return back("settings", "error", "password-mismatch");
        config.adminPassword = hashPassword(password);
        await saveConfig(config);
        return back("settings", "saved", "admin-password-reset");
      }

      case "teacher.delete": {
        const id = String(form.get("teacherId") ?? "");
        config.teachers = config.teachers.filter((t) => t.id !== id);
        await saveConfig(config);
        return back("teachers", "saved", "teacher-deleted");
      }

      case "settings.save": {
        const openedRaw = String(form.get("schoolOpened") ?? "").trim();
        const resumeRaw = String(form.get("nextTermBegins") ?? "").trim();

        let schoolOpened: number | null = null;
        if (openedRaw !== "") {
          const value = Number(openedRaw);
          if (!Number.isFinite(value) || value < 0 || value > 366) {
            return back("settings", "error", "settings-opened");
          }
          schoolOpened = Math.round(value);
        }

        let nextTermBegins: string | null = null;
        if (resumeRaw !== "") {
          const parsed = new Date(`${resumeRaw}T00:00:00`);
          if (!/^\d{4}-\d{2}-\d{2}$/.test(resumeRaw) || Number.isNaN(parsed.getTime())) {
            return back("settings", "error", "settings-resume");
          }
          nextTermBegins = resumeRaw;
        }

        config.settings = { ...config.settings, schoolOpened, nextTermBegins };
        await saveConfig(config);
        return back("settings", "saved", "settings-saved");
      }

      case "term.start": {
        const header = portal.sheet[0] ?? [];
        const terms = new Set<string>();
        const dataRows = portal.sheet.slice(1).filter((row) => {
          const token = layout.meta.token === undefined ? "" : String(row[layout.meta.token] ?? "").trim();
          if (!token) return false;
          if (layout.meta.term !== undefined) {
            const term = String(row[layout.meta.term] ?? "").trim();
            if (term) terms.add(term);
          }
          return true;
        });
        const next = nextTermName([...terms]);
        if (!next) return back("session", "error", "term-last");
        const width = header.length;
        // Only students of the latest term in the sheet move to the new term.
        const latestTerm = [...terms]
          .sort((a, b) => termRank(b) - termRank(a))[0]
          ?.trim()
          .toLowerCase();
        const rows = dataRows
          .filter((row) => {
            if (layout.meta.term === undefined) return true;
            const term = String(row[layout.meta.term] ?? "").trim().toLowerCase();
            return term === "" || term === latestTerm;
          })
          .map((source) => {
            const row = new Array(width).fill("");
            const copy = (field: "token" | "name" | "admissionNo" | "className" | "session") => {
              const index = layout.meta[field];
              if (index !== undefined) row[index] = String(source[index] ?? "");
            };
            copy("token");
            copy("name");
            copy("admissionNo");
            copy("className");
            copy("session");
            if (layout.meta.term !== undefined) row[layout.meta.term] = next;
            return row;
          });
        if (rows.length === 0) return back("session", "error", "session-empty");
        await appendSheetRows(portal.tab, rows);
        const entry = config.sessions.find((s) => s.tab === portal.tab);
        if (entry) entry.activeTerm = next;
        await saveConfig(config);
        return back("session", "saved", "term-started");
      }

      case "session.update": {
        const tab = String(form.get("sessionTab") ?? "");
        const name = String(form.get("name") ?? "").trim();
        const activeTerm = String(form.get("activeTerm") ?? "");
        const entry = config.sessions.find((s) => s.tab === tab);
        if (!entry) return back("session", "error", "session-missing");
        if (!name) return back("session", "error", "session-name");
        if (!TERMS.includes(activeTerm)) return back("session", "error", "term-invalid");
        const newTab = sheetTabName(name);
        if (!newTab) return back("session", "error", "session-name");
        if (newTab !== tab) {
          if (portal.tabs.includes(newTab)) return back("session", "error", "session-exists");
          await renameSheet(tab, newTab);
          entry.tab = newTab;
          if (config.settings.sheet === tab) config.settings.sheet = newTab;
          const nextPromotions: Record<string, string> = {};
          for (const [key, value] of Object.entries(config.promotions)) {
            nextPromotions[key.startsWith(`${tab}!`) ? `${newTab}!${key.slice(tab.length + 1)}` : key] = value;
          }
          config.promotions = nextPromotions;
        }
        entry.name = name;
        entry.activeTerm = activeTerm;
        await saveConfig(config);
        return back("session", "saved", "session-saved");
      }

      case "session.delete": {
        const tab = String(form.get("sessionTab") ?? "");
        const confirm = String(form.get("confirm") ?? "");
        if (!config.sessions.some((s) => s.tab === tab)) {
          return back("session", "error", "session-missing");
        }
        if (tab === (config.settings.sheet ?? portal.tab)) {
          return back("session", "error", "session-current");
        }
        if (config.sessions.length <= 1) return back("session", "error", "session-last");
        if (confirm !== tab) return back("session", "error", "session-confirm");
        await deleteSheet(tab);
        config.sessions = config.sessions.filter((s) => s.tab !== tab);
        for (const key of Object.keys(config.promotions)) {
          if (key.startsWith(`${tab}!`)) delete config.promotions[key];
        }
        if (config.settings.sheet === tab) {
          config.settings.sheet = config.sessions[0]?.tab ?? null;
        }
        await saveConfig(config);
        return back("session", "saved", "session-deleted");
      }

      case "session.activate": {
        const tab = String(form.get("sessionTab") ?? "");
        if (!config.sessions.some((s) => s.tab === tab)) {
          return back("session", "error", "session-missing");
        }
        config.settings.sheet = tab;
        await saveConfig(config);
        return back("session", "saved", "session-active");
      }

      case "session.create": {
        const rawName = String(form.get("name") ?? "").trim();
        const tabName = sheetTabName(rawName);
        if (!rawName || !tabName) return back("session", "error", "session-name");

        const header = portal.sheet[0] ?? [];
        const width = header.length;
        const tokenIndex = layout.meta.token;
        const nameIndex = layout.meta.name;
        const admissionIndex = layout.meta.admissionNo;

        const usedTokens = new Set(
          portal.sheet
            .slice(1)
            .map((row) => normalizeToken(tokenIndex === undefined ? "" : String(row[tokenIndex] ?? "")))
            .filter(Boolean)
        );
        let seq = 0;
        for (const token of usedTokens) {
          const match = /-(\d+)$/.exec(token);
          if (match) seq = Math.max(seq, Number(match[1]));
        }
        const year = rawName.match(/\d{4}/)?.[0] ?? String(new Date().getFullYear());
        const nextToken = () => {
          let token = "";
          do {
            seq += 1;
            token = `DMA-${year}-${String(seq).padStart(3, "0")}`;
          } while (usedTokens.has(normalizeToken(token)));
          usedTokens.add(normalizeToken(token));
          return token;
        };

        const makeRow = (token: string, name: string, admission: string, classKey: string) => {
          const cls = config.classes.find((c) => c.key === classKey);
          if (!cls) return null;
          const row = new Array(width).fill("");
          if (layout.meta.token !== undefined) row[layout.meta.token] = token;
          if (layout.meta.name !== undefined) row[layout.meta.name] = name;
          if (layout.meta.admissionNo !== undefined) row[layout.meta.admissionNo] = admission;
          if (layout.meta.className !== undefined) row[layout.meta.className] = cls.name;
          if (layout.meta.session !== undefined) row[layout.meta.session] = rawName;
          if (layout.meta.term !== undefined) row[layout.meta.term] = "First Term";
          return row;
        };

        const rows: string[][] = [];
        for (const value of form.getAll("promote")) {
          const rowNum = Number(value);
          const target = String(form.get(`class_${rowNum}`) ?? "").trim();
          const source = portal.sheet[rowNum - 1];
          if (!source || !target || target === "graduate") continue;
          const cls = config.classes.find((c) => c.key === target);
          if (!cls) return back("session", "error", "session-class");
          const token =
            (tokenIndex === undefined ? "" : String(source[tokenIndex] ?? "").trim()) || nextToken();
          const name = nameIndex === undefined ? "" : String(source[nameIndex] ?? "").trim();
          const admission =
            admissionIndex === undefined ? "" : String(source[admissionIndex] ?? "").trim();
          const row = makeRow(token, name || "—", admission, target);
          if (row) rows.push(row);
        }

        for (const suffix of ["1", "2", "3"]) {
          const name = String(form.get(`ns_name_${suffix}`) ?? "").trim();
          if (!name) continue;
          const classKey = String(form.get(`ns_class_${suffix}`) ?? "").trim();
          if (!classKey) return back("session", "error", "session-class");
          const admission = String(form.get(`ns_adm_${suffix}`) ?? "").trim();
          const row = makeRow(nextToken(), name, admission, classKey);
          if (!row) return back("session", "error", "session-class");
          rows.push(row);
        }

        if (rows.length === 0) return back("session", "error", "session-empty");

        await createSheet(tabName, [header, ...rows]);
        config.settings = {
          ...config.settings,
          schoolOpened: null,
          nextTermBegins: null,
          sheet: tabName,
        };
        config.promotions = {};
        config.sessions = [
          ...config.sessions.filter((s) => s.tab !== tabName),
          { tab: tabName, name: rawName, activeTerm: TERMS[0] },
        ];
        await saveConfig(config);
        return back("session", "saved", "session-created");
      }

      default:
        return back("classes", "error", "unknown");
    }
  } catch (error) {
    if (error instanceof BridgeError && /exists/i.test(error.message)) {
      return back("session", "error", "session-exists");
    }
    return back("classes", "error", "storage");
  }
}
