"use client";

import { useEffect } from "react";

export default function PrintTokensButton({ title }: { title: string }) {
  useEffect(() => {
    const previous = document.title;
    document.title = title;
    return () => {
      document.title = previous;
    };
  }, [title]);

  return (
    <button className="btn btn-primary" type="button" onClick={() => window.print()}>
      Print list · طباعة القائمة
    </button>
  );
}
