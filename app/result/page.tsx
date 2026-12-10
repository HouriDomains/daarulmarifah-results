import Link from "next/link";
import ResultSlip from "@/app/result-slip";
import { fetchResultSheetCsv, findResultByToken } from "@/lib/sheet";
import PrintControls from "./print-controls";

export const dynamic = "force-dynamic";

export default async function ResultPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const params = await searchParams;
  const token = Array.isArray(params.token) ? params.token[0] : params.token ?? "";

  let result = null;
  let error: string | null = null;

  if (!token.trim()) {
    error = "No result token was supplied. · لم يتم إدخال رمز النتيجة.";
  } else {
    try {
      const { csv } = await fetchResultSheetCsv();
      result = findResultByToken(csv, token);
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
      <ResultSlip result={result} />
    </main>
  );
}
