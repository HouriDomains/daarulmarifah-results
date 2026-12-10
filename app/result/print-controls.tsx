"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function PrintControls({
  name,
  admissionNo,
}: {
  name: string;
  admissionNo: string;
}) {
  // The browser uses the page title as the file name when the result is saved as a PDF.
  useEffect(() => {
    const previous = document.title;
    document.title = `Result ${admissionNo} - ${name}`;
    return () => {
      document.title = previous;
    };
  }, [name, admissionNo]);

  return (
    <div className="actions">
      <Link className="btn btn-ghost" href="/">
        ← Check another result
      </Link>
      <button className="btn btn-primary" type="button" onClick={() => window.print()}>
        Download / print PDF · تحميل PDF
      </button>
    </div>
  );
}
