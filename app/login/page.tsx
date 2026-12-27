import Link from "next/link";
import { authConfigured } from "@/lib/auth";
import { bridgeConfigured } from "@/lib/bridge";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Staff login — Darul Ma'rifah Academy",
  robots: { index: false, follow: false },
};

const ERRORS: Record<string, { en: string; ar: string }> = {
  missing: { en: "Enter your username and password.", ar: "أدخل اسم المستخدم وكلمة المرور." },
  invalid: { en: "The username or password is not correct.", ar: "اسم المستخدم أو كلمة المرور غير صحيحة." },
  storage: {
    en: "The portal storage did not answer. Try again shortly.",
    ar: "لم يستجب مخزن البوابة، حاول مرة أخرى بعد قليل.",
  },
  config: {
    en: "Staff login is not set up on this server yet.",
    ar: "لم يتم إعداد دخول الموظفين على هذا الخادم بعد.",
  },
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  const error = params.error ? ERRORS[params.error] : undefined;
  const ready = authConfigured();

  return (
    <main className="login-page">
      <div className="login-card">
        <div className="login-top">
          <img src="/logo.webp" alt="Darul Ma'rifah Academy crest" width={80} height={80} />
          <h1>Staff portal</h1>
          <p className="ar login-ar">بوابة الموظفين</p>
          <p className="p-sub">
            Teachers and the admin log in here. · يدخل المعلمون والإدارة من هنا.
          </p>
        </div>

        <form className="login-form" method="post" action="/api/login">
          <div className="p-field">
            <label htmlFor="username">Username · اسم المستخدم</label>
            <input
              className="p-input"
              id="username"
              name="username"
              autoComplete="username"
              spellCheck={false}
              required
            />
          </div>
          <div className="p-field">
            <label htmlFor="password">Password · كلمة المرور</label>
            <input
              className="p-input"
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
            />
          </div>
          <button className="btn btn-primary" type="submit">
            Log in · تسجيل الدخول
          </button>
        </form>

        {error && (
          <div className="error" role="alert">
            {error.en}
            <span className="ar inline-ar2">{error.ar}</span>
          </div>
        )}

        {!ready && (
          <div className="notice">
            Login is not set up on this server yet: add <code>PORTAL_SECRET</code>,{" "}
            <code>ADMIN_USERNAME</code> and <code>ADMIN_PASSWORD</code> to the environment
            variables.
          </div>
        )}

        {ready && !bridgeConfigured() && (
          <div className="notice">
            Teacher accounts are not connected yet: add the Apps Script bridge (<code>PORTAL_BRIDGE_URL</code>,{" "}
            <code>PORTAL_BRIDGE_SECRET</code>). The admin can still log in to see the setup steps.
          </div>
        )}

        <p className="hint">
          <Link href="/">← Back to result check · العودة للتحقق من النتيجة</Link>
        </p>
      </div>
    </main>
  );
}
