import { getSession } from "@/lib/auth";
import { redirectTo } from "@/lib/http";
import { appendSheetHeaders, bridgeConfigured, readPortal, saveConfig } from "@/lib/bridge";
import { normalizeKey } from "@/lib/portal";
import { buildLayout } from "@/lib/sheet-layout";

/** Teacher (or admin) changes the subjects offered for one class, or creates a new subject for it. */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return redirectTo("/login");

  const form = await request.formData();
  const action = String(form.get("action") ?? "");
  const classKey = String(form.get("classKey") ?? "");
  const sheet = String(form.get("sheet") ?? "").trim();
  const term = String(form.get("term") ?? "").trim();
  const back = (key: "saved" | "error", value: string) => {
    const query = new URLSearchParams();
    if (sheet) query.set("sheet", sheet);
    if (classKey) query.set("class", classKey);
    if (term) query.set("term", term);
    query.set(key, value);
    return redirectTo(`/teacher?${query.toString()}`);
  };

  if (!bridgeConfigured()) return back("error", "storage");

  try {
    const portal = await readPortal(true, sheet || null);
    const config = portal.config;
    const isAdmin = session.role === "admin";
    const teacher = config && !isAdmin ? config.teachers.find((t) => t.id === session.id) : null;
    if (!config || (!isAdmin && !teacher)) return back("error", "account");

    const cls = config.classes.find((c) => c.key === classKey);
    const allowedKeys = isAdmin ? config.classes.map((c) => c.key) : teacher!.classes;
    if (!cls || !allowedKeys.includes(classKey)) return back("error", "class");

    if (action === "subjects.update") {
      const picked = form.getAll("subjects").map(String);
      const subjects = [...new Set(picked)].filter((key) =>
        config.subjects.some((s) => s.key === key)
      );
      if (subjects.length === 0) return back("error", "no-subjects");
      cls.subjects = subjects;
      await saveConfig(config);
      return back("saved", "subjects-saved");
    }

    if (action === "subjects.add") {
      const key = String(form.get("subjectKey") ?? "");
      if (!config.subjects.some((s) => s.key === key)) return back("error", "subject-missing");
      if (!cls.subjects.includes(key)) {
        cls.subjects.push(key);
        await saveConfig(config);
      }
      return back("saved", "subject-added");
    }

    if (action === "subject.remove") {
      const key = String(form.get("subjectKey") ?? "");
      if (!cls.subjects.includes(key)) return back("error", "subject-missing");
      if (cls.subjects.length <= 1) return back("error", "last-subject");
      cls.subjects = cls.subjects.filter((subjectKey) => subjectKey !== key);
      await saveConfig(config);
      return back("saved", "subject-removed");
    }

    if (action === "subject.create") {
      const name = String(form.get("name") ?? "").trim().replace(/\s+/g, " ");
      const nameAr = String(form.get("nameAr") ?? "").trim();
      const key = normalizeKey(name);
      if (!name || !key || /[\r\n,]/.test(name)) {
        return back("error", "subject-name");
      }
      const layout = buildLayout(portal.sheet[0] ?? []);
      const sheetSubjectKeys = new Set(layout.subjects.map((s) => s.key));
      const hidden = config.settings.hiddenSubjects ?? [];
      const wasHidden = hidden.includes(key);
      if (config.subjects.some((s) => s.key === key) || (sheetSubjectKeys.has(key) && !wasHidden)) {
        return back("error", "subject-exists");
      }
      if (wasHidden) {
        config.settings = {
          ...config.settings,
          hiddenSubjects: hidden.filter((subjectKey) => subjectKey !== key),
        };
      }
      if (!sheetSubjectKeys.has(key)) {
        await appendSheetHeaders(portal.tab, [`${name} CA`, `${name} Exam`]);
      }
      config.subjects.push({ key, name, nameAr });
      if (!cls.subjects.includes(key)) cls.subjects.push(key);
      await saveConfig(config);
      return back("saved", "subject-created");
    }

    return back("error", "unknown");
  } catch {
    return back("error", "storage");
  }
}
