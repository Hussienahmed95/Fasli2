// Run from the project root after npm run build. All storage is local and ephemeral.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { Miniflare } from "miniflare";

test("production Worker protects management pages and preserves teacher activation", async t => {
  const root = path.resolve("dist/server");
  const config = JSON.parse(await readFile(path.join(root, "wrangler.json"), "utf8"));
  const credentials = { ADMIN_SECRET: randomUUID(), OWNER_SECRET: randomUUID() };
  const files = (await readdir(root, { recursive: true })).filter(file => file.endsWith(".js") && file !== config.main);
  const modules = [config.main, ...files].map(file => ({ type: "ESModule", path: path.join(root, file) }));
  const options = {
    modules, modulesRoot: root,
    compatibilityDate: config.compatibility_date, compatibilityFlags: config.compatibility_flags,
    bindings: credentials, d1Databases: ["DB"],
  };
  const mf = new Miniflare(options);
  t.after(() => mf.dispose());
  const origin = "https://fasli.test";
  function request(route, { form, cookie, requestOrigin = origin } = {}) {
    const headers = new Headers();
    if (cookie) headers.set("Cookie", cookie);
    if (form) headers.set("Origin", requestOrigin);
    return mf.dispatchFetch(origin + route, {
      method: form ? "POST" : "GET", headers,
      body: form ? new URLSearchParams(form) : undefined, redirect: "manual",
    });
  }
  async function login(panel, password) {
    const response = await request("/" + panel + "?session=login", { form: { password } });
    assert.equal(response.status, 303);
    const cookie = response.headers.get("Set-Cookie");
    for (const flag of ["HttpOnly", "Secure", "SameSite=Strict"]) assert.ok(cookie.includes(flag));
    return cookie.split(";")[0];
  }
  for (const panel of ["admin", "owner"]) {
    const response = await request("/" + panel);
    assert.equal(response.status, 401);
    assert.match(response.headers.get("Cache-Control"), /no-store/);
    assert.equal(response.headers.get("Referrer-Policy"), "same-origin");
    assert.doesNotMatch(await response.text(), /قائمة الأساتذة|أكواد جاهزة|واجهة الإدارة:/);
    assert.equal((await request("/" + panel, { form: { password: credentials.ADMIN_SECRET } })).status, 401);
  }
  assert.equal((await request("/admin?session=login", { form: { password: "incorrect-test-password" } })).status, 401);
  const admin = await login("admin", credentials.ADMIN_SECRET);
  const owner = await login("owner", credentials.OWNER_SECRET);
  assert.equal((await request("/owner", { cookie: admin })).status, 401);
  assert.equal((await request("/admin", { cookie: owner })).status, 401);
  assert.equal((await request("/owner", { cookie: owner })).status, 200);
  assert.equal((await request("/admin", { cookie: admin })).status, 200);
  const codeForm = { action: "generate_code", plan_type: "monthly", password: credentials.ADMIN_SECRET };
  assert.equal((await request("/admin", { cookie: admin, form: codeForm, requestOrigin: "https://other.test" })).status, 403);
  assert.equal((await request("/admin", { cookie: admin, form: codeForm })).status, 200);
  const db = await mf.getD1Database("DB");
  const { results } = await db.prepare("SELECT code FROM access_codes").all();
  assert.equal(results.length, 1);
  const code = results[0].code;
  const activated = await request("/activate-device", { form: { teacher_name: "مدرّس [اختبار]", access_code: code } });
  assert.equal(activated.status, 302);
  const teacher = activated.headers.get("Set-Cookie").split(";")[0];
  assert.equal((await request("/admin", { cookie: teacher })).status, 401);
  assert.equal((await request("/", { cookie: teacher })).status, 200);
  const activationRequired = await request("/api/school");
  assert.equal(activationRequired.status, 401);
  assert.match((await activationRequired.json()).error, /تفعيل/);
  const account = { email: "teacher@example.invalid", password: randomUUID() };
  for (const action of ["register", "login"]) {
    const result = await mf.dispatchFetch(origin + "/api/school", {
      method: "POST",
      headers: { Cookie: teacher, Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify({ ...account, action, name: "مدرس اختبار" }),
    });
    assert.equal(result.status, 200);
    assert.equal((await result.json()).success, true);
    const session = result.headers.get("Set-Cookie").split(";")[0];
    const school = await request("/api/school", { cookie: teacher + "; " + session });
    assert.equal(school.status, 200);
    const snapshot = await school.json();
    assert.equal(snapshot.data.teacher, "مدرس اختبار");
    if (action === "register") {
      assert.equal(snapshot.data.classes.length, 0);
      assert.equal(snapshot.data.students.length, 0);
      assert.equal(snapshot.data.questions.length, 0);
      snapshot.data.classes.push({ id: "room1", name: "فصلي الأول", stage: "متوسط", subject: "علوم" });
      const saved = await mf.dispatchFetch(origin + "/api/school", {
        method: "POST",
        headers: { Cookie: teacher + "; " + session, Origin: origin, "Content-Type": "application/json" },
        body: JSON.stringify({ ...snapshot, action: "save" }),
      });
      assert.equal(saved.status, 200);
    } else {
      assert.deepEqual(snapshot.data.classes.map(room => room.name), ["فصلي الأول"]);
    }
  }
  const view = await request("/admin", { cookie: admin });
  assert.match(await view.text(), /مدرّس &#91;اختبار&#93;/);
  const logout = await request("/admin?session=logout", { cookie: admin, form: {} });
  assert.equal(logout.status, 303);
  assert.match(logout.headers.get("Set-Cookie"), /Max-Age=0/);
  assert.equal((await request("/admin", { cookie: admin })).status, 401);
  await db.prepare("UPDATE panel_sessions SET expires=0").run();
  assert.equal((await request("/owner", { cookie: owner })).status, 401);
  const active = await login("admin", credentials.ADMIN_SECRET);
  await mf.setOptions({ ...options, bindings: { ADMIN_SECRET: randomUUID() } });
  assert.equal((await request("/admin", { cookie: active })).status, 401);
  assert.equal((await request("/admin?session=login", { form: { password: credentials.ADMIN_SECRET } })).status, 401);
  assert.equal((await request("/owner")).status, 503);
});
