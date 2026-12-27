import { SESSION_COOKIE, sessionCookieOptions } from "@/lib/auth";
import { redirectTo } from "@/lib/http";

export async function POST() {
  const res = redirectTo("/login");
  res.cookies.set(SESSION_COOKIE, "", sessionCookieOptions(0));
  return res;
}
