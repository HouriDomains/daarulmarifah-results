import { DEMO_CSV } from "@/lib/demo";
import { fetchResultSheetCsv } from "@/lib/sheet";
import ResultPortal from "./result-portal";

export const dynamic = "force-dynamic";

async function demoTokens(): Promise<string[]> {
  try {
    const { csv, demo } = await fetchResultSheetCsv();
    if (!demo) return [];
    return csv
      .split("\n")
      .slice(1)
      .map((line) => line.split(",")[0]?.trim())
      .filter((token): token is string => Boolean(token))
      .slice(0, 3);
  } catch {
    return [];
  }
}

export default async function Home() {
  const tokens = await demoTokens();

  return (
    <div className="home">
      <section className="hero">
        <div className="page">
          <header className="masthead">
            <img
              className="masthead-logo"
              src="/logo.webp"
              alt="Darul Ma'rifah Academy crest"
              width={120}
              height={120}
            />
            <p className="ar masthead-ar">دار المعرفة لتحفيظ القرآن والعلوم الإسلامية</p>
            <h1>DARUL MA&apos;RIFAH ACADEMY</h1>
            <p className="tagline">For Qur&apos;an Memorization and Islamic Sciences</p>
            <p className="motto">
              التميز الأكاديمي والمستوى الأخلاقي · Academic Excellence and Moral Standard
            </p>
            <div className="rule" />
          </header>

          <ResultPortal demoTokens={tokens} />
        </div>
      </section>

      <footer className="site-foot">
        <span className="ar">النتائج سرية لكل طالب</span> · Results are confidential to each
        student. © {new Date().getFullYear()} Darul Ma&apos;rifah Academy.
      </footer>
    </div>
  );
}
