import { redirectTo } from "@/lib/http";
import {
  SESSION_COOKIE,
  authConfigured,
  createSessionToken,
  safeEqual,
  sessionCookieOptions,
  verifyPassword,
} from "@/lib/auth";
import { readConfig } from "@/lib/bridge";

export async function POST(request: Request) {
  if (!authConfigured()) return redirectTo("/login?error=config");

  const form = await request.formData();
  const username = String(form.get("username") ?? "").trim();
  const password = String(form.get("password") ?? "");
  if (!username || !password) return redirectTo("/login?error=missing");

  const adminUser = process.env.ADMIN_USERNAME?.trim() ?? "";
  const adminPassword = process.env.ADMIN_PASSWORD ?? "";
  if (
    adminUser &&
    adminPassword &&
    username.toLowerCase() === adminUser.toLowerCase() &&
    safeEqual(password, adminPassword)
  ) {
    const res = redirectTo("/admin");
    res.cookies.set(
      SESSION_COOKIE,
      createSessionToken({ role: "admin", username: adminUser, name: "Administrator" }),
      sessionCookieOptions()
    );
    return res;
  }

  try {
    const config = await readConfig(true);
    const teacher = config?.teachers.find(
      (t) => t.username.toLowerCase() === username.toLowerCase()
    );
    if (teacher && verifyPassword(password, teacher.password)) {
      const res = redirectTo("/teacher");
      res.cookies.set(
        SESSION_COOKIE,
        createSessionToken({
          role: "teacher",
          id: teacher.id,
          username: teacher.username,
          name: teacher.name,
        }),
        sessionCookieOptions()
      );
      return res;
    }
  } catch {
    return redirectTo("/login?error=storage");
  }

  return redirectTo("/login?error=invalid");
}
