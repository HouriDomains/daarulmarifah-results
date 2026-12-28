import Link from "next/link";
import ResultSlip from "@/app/result-slip";
import { readConfig } from "@/lib/bridge";
import {
  findClass,
  mergeSheetSubjects,
  stageLabel,
  visibleKeysForClass,
  type PortalConfig,
} from "@/lib/portal";
import { fetchResultSheetCsv, findResultByToken, parseCsv, type StudentResult } from "@/lib/sheet";
import PrintControls from "./print-controls";

export const dynamic = "force-dynamic";

export default async function ResultPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const params = await searchParams;
  const token = Array.isArray(params.token) ? params.token[0] : params.token ?? "";

  let result: StudentResult | null = null;
  let error: string | null = null;
  let stage: { en: string; ar: string } | undefined;
  let nextTermBegins: string | null = null;

  if (!token.trim()) {
    error = "No result token was supplied. · لم يتم إدخال رمز النتيجة.";
  } else {
    try {
      // Staff portal settings: the current session sheet, subject visibility per class
      // and the school-opened count. Without the portal the slip falls back to the sheet.
      let config: PortalConfig | null = null;
      try {
        config = await readConfig(false);
      } catch {
        config = null;
      }

      const { csv } = await fetchResultSheetCsv(config?.settings.sheet ?? null);

      // Pick up subjects that exist in the sheet but are missing from the config.
      if (config) {
        try {
          const table = parseCsv(csv);
          if (table.length > 0) mergeSheetSubjects(config, [table[0]]);
        } catch {
          // The CSV is not parseable; the config stays as it is.
        }
      }

      const cfg = config;
      const sessionDef = cfg
        ? cfg.sessions.find((s) => s.tab === (cfg.settings.sheet ?? "")) ?? cfg.sessions[0]
        : undefined;
      result = findResultByToken(
        csv,
        token,
        cfg
          ? {
              visibleSubjects: (className: string) => visibleKeysForClass(cfg, className),
              preferredTerm: sessionDef?.activeTerm ?? null,
            }
          : {}
      );

      if (result && cfg) {
        const cls = findClass(cfg, result.className);
        if (cls) stage = stageLabel(cls.stage);
        if (cfg.settings.schoolOpened !== null) {
          result = { ...result, schoolOpened: cfg.settings.schoolOpened };
        }
        nextTermBegins = cfg.settings.nextTermBegins;
      }

      if (!result) {
        error =
          "No result was found for that token. Check it and try again. · لا توجد نتيجة لهذا الرمز، يرجى التحقق والمحاولة مرة أخرى.";
      }
    } catch (caught) {
      error =
        caught instanceof Error
          ? caught.message
          : "The result service is unavailable right now. Please try again shortly.";
    }
  }

  if (!result) {
    return (
      <main className="page result-page">
        <div className="result-fallback">
          <img src="/logo.webp" alt="Darul Ma'rifah Academy crest" width={88} height={88} />
          <h1>Result not available</h1>
          <p className="ar">النتيجة غير متاحة</p>
          <div className="error" role="alert">
            {error}
          </div>
          <Link className="btn btn-primary" href="/">
            Try another token · جرّب رمزاً آخر
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="page result-page">
      <PrintControls name={result.name} admissionNo={result.admissionNo} />
      <ResultSlip result={result} stage={stage} nextTermBegins={nextTermBegins} />
    </main>
  );
}
