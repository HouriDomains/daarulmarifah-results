import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Darul Ma'rifah Academy — Student Result Portal",
  description:
    "Check and print your termly result slip securely with the token issued by the school.",
  icons: { icon: "/logo.webp" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
