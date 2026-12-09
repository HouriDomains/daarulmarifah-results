"use client";

import Link from "next/link";

export default function PrintControls() {
  return (
    <div className="actions">
      <Link className="btn btn-ghost" href="/">
        ← Check another result
      </Link>
      <button className="btn btn-primary" type="button" onClick={() => window.print()}>
        Download / print PDF
      </button>
    </div>
  );
}
