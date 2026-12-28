"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function BroadsheetPrintControls({
  title,
}: {
  title: string;
}) {
  // The browser uses the page title as the file name when the page is saved as a PDF.
  useEffect(() => {
    const previous = document.title;
    document.title = title;
    return () => {
      document.title = previous;
    };
  }, [title]);

  return (
    <div className="actions">
      <Link className="btn btn-ghost" href="/teacher/dashboard">
        ← Dashboard · لوحة المعلم
      </Link>
      <button className="btn btn-primary" type="button" onClick={() => window.print()}>
        Print broadsheet · طباعة كشف الصف
      </button>
    </div>
  );
}
