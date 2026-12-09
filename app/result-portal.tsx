"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

export default function ResultPortal({ demoTokens }: { demoTokens: string[] }) {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function checkResult(event: React.FormEvent) {
    event.preventDefault();
    const value = token.trim();
    if (!value) {
      setError("Please enter your result token. · من فضلك أدخل رمز النتيجة.");
      return;
    }
    setError(null);
    startTransition(() => {
      router.push(`/result?token=${encodeURIComponent(value)}`);
    });
  }

  return (
    <form className="token-card" onSubmit={checkResult}>
      <h2>Check your result</h2>
      <p className="ar card-ar">تحقق من نتيجة الطالب</p>
      <p>
        Enter the result token issued to you by the school office. Each token unlocks one
        student&apos;s result slip for the session.
        <br />
        <span className="ar inline-ar">
          أدخل رمز النتيجة الذي منحتك إياه إدارة المدرسة لعرض كشف نتيجتك.
        </span>
      </p>

      <div className="field">
        <input
          type="text"
          value={token}
          onChange={(event) => setToken(event.target.value)}
          placeholder="e.g. DM-2026-001"
          aria-label="Result token"
          autoComplete="off"
          spellCheck={false}
        />
        <button className="btn btn-primary" type="submit" disabled={pending}>
          {pending ? "Opening…" : "Check result"}
        </button>
      </div>

      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}

      {demoTokens.length > 0 && (
        <div className="demo-note">
          Demo data is showing because no Google Sheet is connected yet. Try{" "}
          {demoTokens.map((t, i) => (
            <strong key={t}>
              {t}
              {i < demoTokens.length - 1 ? ", " : ""}
            </strong>
          ))}
          . <span className="ar">بيانات تجريبية</span> — add <code>GOOGLE_SHEET_ID</code> to{" "}
          <code>.env.local</code> to load real results.
        </div>
      )}

      <p className="hint">
        Lost your token? Contact the school office. Tokens are case-insensitive.
      </p>
    </form>
  );
}
