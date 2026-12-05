import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

type Panel = "admin" | "owner";
const sessionSeconds = 60 * 60;
const attemptWindow = 10 * 60 * 1000;
const maxAttempts = 10;

export const panelHeaders = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "private, no-store",
  "Content-Security-Policy": "frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  // Native form submissions need their origin for the same-origin panel checks below.
  "Referrer-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
};

export function matchesSecret(value: FormDataEntryValue | null, secret?: string): boolean {
  if (typeof value !== "string" || !secret) return false;
  const hash = (text: string) => createHash("sha256").update(text).digest();
  return timingSafeEqual(hash(value), hash(secret));
}

function signInPage(panel: Panel, status: number, message = "") {
  const title = panel === "owner" ? "دخول المالك" : "دخول الإدارة";
  return new Response(`<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>${title} | فصلي</title>
<style>body{font:1.1rem system-ui;background:#f4f2fa;margin:0;display:grid;place-items:center;min-height:100vh}
main{padding:2rem;background:white;border-radius:1rem;width:min(80vw,23rem)}form{display:grid;gap:.8rem}
input,button{font:inherit;padding:.65rem}button{color:white;background:#6743a8;border:0;border-radius:.5rem}</style>
<main><h1>${title}</h1><p>${message}</p><form method="post" action="/${panel}?session=login">
<label for="password">كلمة المرور</label><input id="password" name="password" type="password" autocomplete="current-password" required>
<button>تسجيل الدخول</button></form></main></html>`, { status, headers: panelHeaders });
}

function redirect(panel: Panel, cookie: string) {
  return new Response(null, {
    status: 303,
    headers: { ...panelHeaders, Location: "/" + panel, "Set-Cookie": cookie },
  });
}

function sessionKey(secret: string, panel: Panel, token: string) {
  return createHmac("sha256", secret).update(panel + ":" + token).digest("hex");
}

async function countLogin(db: D1Database, panel: Panel, ip: string, now: number) {
  const bucket = createHash("sha256").update(`panel:${panel}:${ip}:${Math.floor(now / attemptWindow)}`).digest("hex");
  await db.prepare("CREATE TABLE IF NOT EXISTS auth_attempts (bucket TEXT PRIMARY KEY, count INTEGER NOT NULL, expires INTEGER NOT NULL)").run();
  const attempt = await db.prepare(
    "INSERT INTO auth_attempts (bucket,count,expires) VALUES (?,1,?) ON CONFLICT(bucket) DO UPDATE SET count=count+1 RETURNING count",
  ).bind(bucket, now + attemptWindow).first<{ count: number }>();
  return attempt && attempt.count <= maxAttempts;
}

// A null response is the only path to protected data and administrative actions.
export async function guardPanel(request: Request, db: D1Database, panel: Panel, secret?: string): Promise<Response | null> {
  if (!secret?.trim()) return new Response("الدخول الإداري غير متاح مؤقتًا.", { status: 503, headers: panelHeaders });
  const url = new URL(request.url);
  if (!["GET", "HEAD", "POST"].includes(request.method)) {
    return new Response(null, { status: 405, headers: { ...panelHeaders, Allow: "GET, HEAD, POST" } });
  }
  const post = request.method === "POST";
  if (post && request.headers.get("Origin") !== url.origin) {
    return signInPage(panel, 403, "تعذّر التحقق من مصدر الطلب. افتح صفحة الدخول مجددًا ثم أعد المحاولة.");
  }
  const name = "__Host-fasli-" + panel;
  const flags = "; Path=/; HttpOnly; Secure; SameSite=Strict";
  const cookie = (request.headers.get("Cookie") || "").split(";").map(s => s.trim()).find(s => s.startsWith(name + "="));
  const token = cookie?.slice(name.length + 1);
  const key = token && /^[a-f0-9]{64}$/.test(token) ? sessionKey(secret, panel, token) : null;
  const action = url.searchParams.get("session");
  const now = Date.now();
  try {
    if (post && action === "login") {
      if (!await countLogin(db, panel, request.headers.get("CF-Connecting-IP") || "local", now)) {
        return signInPage(panel, 429, "محاولات كثيرة. جرّب بعد عشر دقائق.");
      }
      let form: FormData;
      try { form = await request.formData(); }
      catch { return signInPage(panel, 400, "تعذرت قراءة طلب الدخول."); }
      if (!matchesSecret(form.get("password"), secret)) return signInPage(panel, 401, "كلمة المرور غير صحيحة.");
      const next = randomBytes(32).toString("hex");
      await db.prepare("CREATE TABLE IF NOT EXISTS panel_sessions (digest TEXT PRIMARY KEY, expires INTEGER NOT NULL)").run();
      await db.batch([
        db.prepare("DELETE FROM panel_sessions WHERE expires<=? OR digest=?").bind(now, key),
        db.prepare("DELETE FROM auth_attempts WHERE expires<=?").bind(now),
        db.prepare("INSERT INTO panel_sessions (digest,expires) VALUES (?,?)").bind(sessionKey(secret, panel, next), now + sessionSeconds * 1000),
      ]);
      return redirect(panel, name + "=" + next + flags + "; Max-Age=" + sessionSeconds);
    }
    if (post && action === "logout") {
      if (key) await db.prepare("DELETE FROM panel_sessions WHERE digest=?").bind(key).run();
      return redirect(panel, name + "=" + flags + "; Max-Age=0");
    }
    if (key && await db.prepare("SELECT 1 FROM panel_sessions WHERE digest=? AND expires>?").bind(key, now).first()) return null;
    return signInPage(panel, 401);
  } catch {
    return new Response("تعذّر التحقق من الجلسة. حاول لاحقًا.", { status: 503, headers: panelHeaders });
  }
}
