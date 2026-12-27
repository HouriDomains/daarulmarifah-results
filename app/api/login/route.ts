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
import type { PortalConfig } from "@/lib/portal";

export async function POST(request: Request) {
  if (!authConfigured()) return redirectTo("/login?error=config");

  const form = await request.formData();
  const username = String(form.get("username") ?? "").trim();
  const password = String(form.get("password") ?? "");
  if (!username || !password) return redirectTo("/login?error=missing");

  const adminUser = process.env.ADMIN_USERNAME?.trim() ?? "";
  const adminPassword = process.env.ADMIN_PASSWORD ?? "";
  const adminName =
    Boolean(adminUser) && username.toLowerCase() === adminUser.toLowerCase();

  let config: PortalConfig | null = null;
  let bridgeOk = true;
  try {
    config = await readConfig(true);
  } catch {
    config = null;
    bridgeOk = false;
  }

  if (adminName) {
    // The saved password wins once the admin has reset it. Until then the
    // environment password is used.
    const saved = config?.adminPassword ?? "";
    const ok = saved
      ? verifyPassword(password, saved)
      : Boolean(adminPassword) && safeEqual(password, adminPassword);
    if (ok) {
      const res = redirectTo("/admin");
      res.cookies.set(
        SESSION_COOKIE,
        createSessionToken({ role: "admin", username: adminUser, name: "Administrator" }),
        sessionCookieOptions()
      );
      return res;
    }
  }

  if (config) {
    const teacher = config.teachers.find(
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
  } else if (!bridgeOk && !adminName) {
    // A teacher cannot be checked when the portal storage does not answer.
    return redirectTo("/login?error=storage");
  }

  return redirectTo("/login?error=invalid");
}
