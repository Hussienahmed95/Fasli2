import handler from "vinext/server/fetch-handler";
import { runWithConnectorBinding } from "../lib/connector-context";
import type { ConnectorBinding } from "../lib/connector-contract.mjs";

import { guardPanel, matchesSecret, panelHeaders } from "./panel-auth";

// Panel templates translate square brackets into tags, so encode them as well.
function panelText(text: string) {
  const entities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;", "[": "&#91;", "]": "&#93;" };
  return text.replace(/[&<>"'\[\]]/g, character => entities[character]);
}

function h(str: string) {
  return str.replace(/\[/g, "\x3c").replace(/\]/g, "\x3e");
}

const worker = {
  async fetch(request: Request, env: Cloudflare.Env & { DB: D1Database }, ctx: ExecutionContext<{ CONNECTORS?: ConnectorBinding }>) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "");
    if (path === "/admin" || path === "/owner") {
      const panel = path === "/admin" ? "admin" : "owner";
      const secret = panel === "admin" ? env.ADMIN_SECRET : env.OWNER_SECRET;
      const denied = await guardPanel(request, env.DB, panel, secret);
      if (denied) return denied;
    }

    try {
      await env.DB.batch([
        env.DB.prepare("CREATE TABLE IF NOT EXISTS site_settings (key TEXT PRIMARY KEY, value TEXT)"),
        env.DB.prepare("CREATE TABLE IF NOT EXISTS access_codes (code TEXT PRIMARY KEY, status TEXT, device_token TEXT, created_at TEXT, teacher_name TEXT, expires_at TEXT)")
      ]);
      try { await env.DB.prepare("ALTER TABLE access_codes ADD COLUMN teacher_name TEXT").run(); } catch (e) {}
      try { await env.DB.prepare("ALTER TABLE access_codes ADD COLUMN expires_at TEXT").run(); } catch (e) {}
    } catch (e) {}

    if (path === "/owner") {
      let alertMsg = "";

      if (request.method === "POST") {
        const formData = await request.formData();
        const password = formData.get("password");
        const action = formData.get("action");

        if (!matchesSecret(password, env.OWNER_SECRET)) {
          alertMsg = h('[div style="background:#fee2e2;color:#dc2626;padding:14px;border-radius:12px;margin-bottom:16px;font-weight:bold;"]❌ الرمز السري للمالك غير صحيح[/div]');
        } else {
          if (action === "admin_on" || action === "admin_off") {
            const val = action === "admin_on" ? "on" : "off";
            await env.DB.prepare("INSERT INTO site_settings (key, value) VALUES ('admin_panel_status', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(val).run();
            alertMsg = val === "off"
              ? h('[div style="background:#fef3c7;color:#d97706;padding:14px;border-radius:12px;margin-bottom:16px;font-weight:bold;"]🔒 تم إطفاء واجهة الإدارة (/admin) بالكامل[/div]')
              : h('[div style="background:#dcfce7;color:#16a34a;padding:14px;border-radius:12px;margin-bottom:16px;font-weight:bold;"]⚡ تم تشغيل واجهة الإدارة (/admin) بنجاح[/div]');
          } else if (action === "site_on" || action === "site_off") {
            const val = action === "site_on" ? "on" : "off";
            await env.DB.prepare("INSERT INTO site_settings (key, value) VALUES ('status', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(val).run();
            alertMsg = val === "off"
              ? h('[div style="background:#fef3c7;color:#d97706;padding:14px;border-radius:12px;margin-bottom:16px;font-weight:bold;"]⛔ تم إيقاف التطبيق بالكامل[/div]')
              : h('[div style="background:#dcfce7;color:#16a34a;padding:14px;border-radius:12px;margin-bottom:16px;font-weight:bold;"]✅ تم تشغيل التطبيق بالكامل[/div]');
          }
        }
      }

      let adminPanelStatus = "تعمل ومفتوحة 🟢";
      let siteStatus = "تعمل 🟢";
      try {
        const aRow = await env.DB.prepare("SELECT value FROM site_settings WHERE key = 'admin_panel_status'").first<{ value: string }>();
        if (aRow?.value === "off") adminPanelStatus = "مطفأة ومقفلة 🔴";
        const sRow = await env.DB.prepare("SELECT value FROM site_settings WHERE key = 'status'").first<{ value: string }>();
        if (sRow?.value === "off") siteStatus = "متوقفة 🔴";
      } catch (e) {}

      const ownerPage = h(
        '[!DOCTYPE html][html lang="ar" dir="rtl"][head][meta charset="UTF-8"][meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0"][title]لوحة المالك العليا - fasli2[/title]' +
        '[style]*{box-sizing:border-box;}body{font-family:system-ui,sans-serif;display:flex;justify-content:center;align-items:center;min-height:100vh;margin:0;background:#0f172a;color:#f8fafc;padding:16px;}.card{background:#1e293b;padding:28px 20px;border-radius:24px;box-shadow:0 12px 30px rgba(0,0,0,0.3);max-width:440px;width:100%;text-align:center;border:1px solid #334155;}h2{margin:0 0 8px;font-size:24px;}.stats{display:flex;justify-content:center;gap:8px;flex-wrap:wrap;margin-bottom:18px;}.badge{padding:8px 14px;border-radius:50px;font-size:13px;font-weight:bold;background:#0f172a;border:1px solid #334155;}input{width:100%;padding:16px;border:2px solid #475569;background:#0f172a;color:white;border-radius:14px;font-size:18px;text-align:center;margin-bottom:16px;outline:none;}.section-title{font-size:14px;color:#94a3b8;margin:14px 0 8px;text-align:right;font-weight:bold;}.btns{display:flex;gap:10px;margin-bottom:12px;}button{flex:1;padding:15px 10px;border:none;border-radius:14px;font-size:16px;font-weight:bold;color:white;cursor:pointer;}.btn-on{background:#16a34a;}.btn-off{background:#dc2626;}.btn-link{display:block;margin-top:16px;color:#38bdf8;text-decoration:none;font-size:14px;}[/style][/head]' +
        '[body][div class="card"][h2]👑 لوحة التحكم العليا (المالك - fasli2)[/h2][p style="color:#94a3b8;font-size:13px;margin:0 0 16px;"]تحكم مركزي في واجهة الإدارة والتطبيق[/p]' +
        '[div class="stats"][span class="badge"]واجهة الإدارة: ' + adminPanelStatus + '[/span][span class="badge"]التطبيق: ' + siteStatus + '[/span][/div]' +
        alertMsg +
        '[form method="POST"][input type="password" name="password" placeholder="أدخل الرمز السري للمالك" required]' +
        '[div class="section-title"]التحكم بواجهة الإدارة (/admin):[/div]' +
        '[div class="btns"][button type="submit" name="action" value="admin_on" class="btn-on"]⚡ تشغيل واجهة الإدارة[/button][button type="submit" name="action" value="admin_off" class="btn-off"]🔒 إطفاء واجهة الإدارة[/button][/div]' +
        '[div class="section-title"]التحكم السريع بالتطبيق بالكامل:[/div]' +
        '[div class="btns"][button type="submit" name="action" value="site_on" class="btn-on"]✅ تشغيل التطبيق[/button][button type="submit" name="action" value="site_off" class="btn-off"]⛔ إيقاف التطبيق[/button][/div]' +
        '[/form][a href="/admin" class="btn-link"]الانتقال إلى واجهة الإدارة العادية ←[/a][form method="post" action="/owner?session=logout"][button type="submit"]تسجيل الخروج[/button][/form][/div][/body][/html]'
      );

      return new Response(ownerPage, {
        headers: panelHeaders
      });
    }
    if (path === "/admin") {
      try {
        const adminLockRow = await env.DB.prepare("SELECT value FROM site_settings WHERE key = 'admin_panel_status'").first<{ value: string }>();
        if (adminLockRow?.value === "off") {
          const lockedAdminPage = h(
            '[!DOCTYPE html][html lang="ar" dir="rtl"][head][meta charset="UTF-8"][meta name="viewport" content="width=device-width, initial-scale=1.0"][title]اللوحة مقفلة - fasli2[/title]' +
            '[style]body{font-family:system-ui,sans-serif;display:flex;justify-content:center;align-items:center;height:100vh;margin:0;background:#0f172a;color:white;text-align:center;padding:76px 20px 24px;}.box{background:#1e293b;padding:40px 24px;border-radius:24px;border:1px solid #334155;max-width:400px;width:100%;}[/style][/head]' +
            '[body][div class="box"][div style="font-size:60px;margin-bottom:12px;"]🔒[/div][h2 style="color:#f87171;margin:0 0 10px;"]تم إطفاء لوحة الإدارة[/h2][p style="color:#94a3b8;font-size:16px;margin:0;"]هذه الواجهة متوقفة ومقفلة حالياً من قبل المالك الأعلى.[/p][form method="post" action="/admin?session=logout"][button type="submit"]تسجيل الخروج[/button][/form][/div][/body][/html]'
          );
          return new Response(lockedAdminPage, {
            status: 403,
            headers: panelHeaders
          });
        }
      } catch {
        return new Response("تعذّر التحقق من حالة لوحة الإدارة.", { status: 503, headers: panelHeaders });
      }

      let alertMsg = "";

      if (request.method === "POST") {
        const formData = await request.formData();
        const password = formData.get("password");
        const action = formData.get("action");
        const targetCode = formData.get("target_code")?.toString();

        if (!matchesSecret(password, env.ADMIN_SECRET)) {
          alertMsg = h('[div style="background:#fee2e2;color:#dc2626;padding:14px;border-radius:12px;margin-bottom:16px;font-weight:bold;"]❌ كلمة سر الإدارة غير صحيحة[/div]');
        } else {
          if (action === "on" || action === "off") {
            await env.DB.prepare("INSERT INTO site_settings (key, value) VALUES ('status', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(action).run();
            alertMsg = action === "off"
              ? h('[div style="background:#fef3c7;color:#d97706;padding:14px;border-radius:12px;margin-bottom:16px;font-weight:bold;"]⛔ تم إيقاف المنصة بالكامل[/div]')
              : h('[div style="background:#dcfce7;color:#16a34a;padding:14px;border-radius:12px;margin-bottom:16px;font-weight:bold;"]✅ تم تفعيل المنصة بنجاح[/div]');
          } else if (action === "generate_code") {
            const planType = formData.get("plan_type")?.toString() || "monthly";
            const randomNum = Math.floor(100000 + Math.random() * 900000);
            const newCode = "F2-" + randomNum;

            let expiresAt = "";
            let planLabel = "مفتوح (دائم)";
            if (planType === "monthly") {
              expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split("T")[0];
              planLabel = "شهري (ينتهي: " + expiresAt + ")";
            } else if (planType === "yearly") {
              expiresAt = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split("T")[0];
              planLabel = "سنوي (ينتهي: " + expiresAt + ")";
            }

            await env.DB.prepare(
              "INSERT INTO access_codes (code, status, device_token, created_at, teacher_name, expires_at) VALUES (?, 'unused', '', datetime('now'), '', ?)"
            ).bind(newCode, expiresAt).run();

            alertMsg = h('[div style="background:#dbeafe;color:#1e40af;padding:16px;border-radius:14px;margin-bottom:16px;border:1px solid #93c5fd;"][div style="font-size:15px;margin-bottom:4px;"]🎟️ كود التفعيل الجديد (fasli2):[/div][div style="font-size:13px;margin-bottom:8px;color:#1d4ed8;"]الباقة: ' + planLabel + '[/div][div style="font-size:26px;font-weight:900;letter-spacing:2px;user-select:all;background:white;padding:8px;border-radius:8px;"]' + newCode + '[/div][/div]');
          } else if (action === "revoke_all") {
            await env.DB.prepare("DELETE FROM access_codes").run();
            alertMsg = h('[div style="background:#fee2e2;color:#dc2626;padding:14px;border-radius:12px;margin-bottom:16px;font-weight:bold;"]🗑️ تم إلغاء جميع الأكواد وطرد كل المستخدمين[/div]');
          } else if (action === "pause_single" && targetCode) {
            await env.DB.prepare("UPDATE access_codes SET status = 'paused' WHERE code = ?").bind(targetCode).run();
            alertMsg = h('[div style="background:#fef3c7;color:#d97706;padding:12px;border-radius:12px;margin-bottom:16px;font-weight:bold;"]⏸️ تم إيقاف الكود (' + panelText(targetCode) + ') وطرد جهازه مؤقتاً[/div]');
          } else if (action === "resume_single" && targetCode) {
            const row = await env.DB.prepare("SELECT device_token FROM access_codes WHERE code = ?").bind(targetCode).first<{ device_token: string }>();
            const restoredStatus = row?.device_token ? "used" : "unused";
            await env.DB.prepare("UPDATE access_codes SET status = ? WHERE code = ?").bind(restoredStatus, targetCode).run();
            alertMsg = h('[div style="background:#dcfce7;color:#16a34a;padding:12px;border-radius:12px;margin-bottom:16px;font-weight:bold;"]▶️ تم إعادة تشغيل الكود (' + panelText(targetCode) + ')[/div]');
          } else if (action === "delete_single" && targetCode) {
            await env.DB.prepare("DELETE FROM access_codes WHERE code = ?").bind(targetCode).run();
            alertMsg = h('[div style="background:#fee2e2;color:#dc2626;padding:12px;border-radius:12px;margin-bottom:16px;font-weight:bold;"]🗑️ تم حذف الكود (' + panelText(targetCode) + ') نهائياً[/div]');
          }
        }
      }
      let currentStatus = "مفعّلة (تعمل)";
      let statusColor = "#16a34a";
      let unusedCount = 0;
      let activeUsersCount = 0;
      let codesListHtml = "";

      try {
        const row = await env.DB.prepare("SELECT value FROM site_settings WHERE key = 'status'").first<{ value: string }>();
        if (row?.value === "off") { currentStatus = "متوقفة حالياً"; statusColor = "#dc2626"; }
        const uRes = await env.DB.prepare("SELECT COUNT(*) as c FROM access_codes WHERE status = 'unused'").first<{ c: number }>();
        const aRes = await env.DB.prepare("SELECT COUNT(*) as c FROM access_codes WHERE status = 'used'").first<{ c: number }>();
        unusedCount = uRes?.c || 0;
        activeUsersCount = aRes?.c || 0;

        const todayStr = new Date().toISOString().split("T")[0];
        const allCodes = await env.DB.prepare("SELECT code, status, teacher_name, expires_at FROM access_codes ORDER BY created_at DESC").all<{ code: string; status: string; teacher_name: string; expires_at: string }>();
        if (allCodes.results && allCodes.results.length > 0) {
          codesListHtml = allCodes.results.map(item => {
            const isExpired = item.expires_at && item.expires_at < todayStr;
            const isPaused = item.status === "paused";
            const tName = item.teacher_name ? ("👤 " + panelText(item.teacher_name)) : "⏳ بانتظار دخول الأستاذ...";
            const expText = item.expires_at ? ("📅 ينتهي: " + panelText(item.expires_at)) : "♾️ مفتوح";
            
            let stateLabel = item.status === "used" ? "🟢 مفعل" : (isPaused ? "🔴 متوقف" : "🔵 جاهز");
            if (isExpired) stateLabel = "⚠️ منتهي الصلاحية";

            const toggleAction = isPaused ? "resume_single" : "pause_single";
            const toggleText = isPaused ? "▶️ تشغيل" : "⛔ إيقاف";
            const toggleBg = isPaused ? "#16a34a" : "#d97706";

            return '[div class="code-row"]' +
              '[div style="text-align:right;"]' +
              '[div style="font-weight:bold;color:#1e293b;font-size:15px;"]' + tName + '[/div]' +
              '[strong style="font-size:15px;letter-spacing:1px;color:#2563eb;display:block;"]' + panelText(item.code) + '[/strong]' +
              '[small style="font-size:12px;color:#64748b;display:block;"]' + stateLabel + ' | ' + expText + '[/small]' +
              '[/div]' +
              '[div style="display:flex;gap:6px;"]' +
              '[button type="submit" name="action" value="' + toggleAction + '" data-code="' + panelText(item.code) + '" onclick="document.getElementById(\'targetCodeInput\').value=this.dataset.code" style="background:' + toggleBg + ';padding:8px 12px;font-size:13px;border-radius:8px;"]' + toggleText + '[/button]' +
              '[button type="submit" name="action" value="delete_single" data-code="' + panelText(item.code) + '" onclick="document.getElementById(\'targetCodeInput\').value=this.dataset.code;return confirm(\'حذف الكود نهائياً؟\')" style="background:#ef4444;padding:8px 10px;font-size:13px;border-radius:8px;"]🗑️[/button]' +
              '[/div][/div]';
          }).join("");
        } else {
          codesListHtml = '[p style="color:#94a3b8;font-size:14px;"]لا توجد أكواد حالياً[/p]';
        }
      } catch (e) {}

      const adminPage = h(
        '[!DOCTYPE html][html lang="ar" dir="rtl"][head][meta charset="UTF-8"][meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0"][title]إدارة fasli2[/title]' +
        '[style]*{box-sizing:border-box;}body{font-family:system-ui,sans-serif;display:flex;justify-content:center;align-items:center;min-height:100vh;margin:0;background:#f1f5f9;color:#1e293b;padding:16px;}.card{background:white;padding:28px 20px;border-radius:24px;box-shadow:0 12px 30px rgba(0,0,0,0.08);max-width:440px;width:100%;text-align:center;}h2{margin:0 0 12px;font-size:26px;}.stats{display:flex;justify-content:center;gap:8px;flex-wrap:wrap;margin-bottom:18px;}.badge{padding:6px 12px;border-radius:50px;font-size:14px;font-weight:bold;background:#f8fafc;border:1px solid #e2e8f0;}input[type="password"],select{width:100%;padding:14px;border:2px solid #cbd5e1;border-radius:14px;font-size:16px;text-align:center;margin-bottom:10px;outline:none;background:white;}.btns{display:flex;gap:10px;margin-bottom:12px;}button{flex:1;padding:16px 10px;border:none;border-radius:14px;font-size:17px;font-weight:bold;color:white;cursor:pointer;}.btn-on{background:#16a34a;}.btn-off{background:#dc2626;}.btn-gen{background:#2563eb;width:100%;margin-bottom:10px;font-size:18px;}.btn-del{background:#64748b;width:100%;font-size:15px;padding:12px;}.codes-box{margin-top:20px;border-top:1px solid #e2e8f0;padding-top:14px;}.code-row{display:flex;justify-content:space-between;align-items:center;background:#f8fafc;border:1px solid #e2e8f0;padding:10px 12px;border-radius:12px;margin-bottom:8px;}[/style][/head]' +
        '[body][div class="card"][h2]لوحة تحكم الإدارة (fasli2)[/h2][div class="stats"][span class="badge" style="color:' + statusColor + '"]الحالة: ' + currentStatus + '[/span][span class="badge" style="color:#2563eb"]أكواد جاهزة: ' + unusedCount + '[/span][span class="badge" style="color:#0f172a"]أجهزة مفعلة: ' + activeUsersCount + '[/span][/div]' +
        alertMsg +
        '[form method="POST"][input type="hidden" name="target_code" id="targetCodeInput" value=""][input type="password" name="password" placeholder="أدخل كلمة سر الإدارة" required]' +
        '[select name="plan_type"][option value="monthly"]📅 اشتراك شهري (30 يوم)[/option][option value="yearly"]📆 اشتراك سنوي (365 يوم)[/option][option value="unlimited"]♾️ مفتوح (بدون تاريخ انتهاء)[/option][/select]' +
        '[button type="submit" name="action" value="generate_code" class="btn-gen"]🎟️ توليد كود لشخص جديد[/button][div class="btns"][button type="submit" name="action" value="on" class="btn-on"]✅ تشغيل[/button][button type="submit" name="action" value="off" class="btn-off"]⛔ إيقاف[/button][/div][button type="submit" name="action" value="revoke_all" class="btn-del" onclick="return confirm(\'تأكيد إلغاء جميع الأكواد؟\')"]🗑️ إلغاء جميع الأكواد وطرد الكل[/button]' +
        '[div class="codes-box"][h3 style="font-size:16px;margin:0 0 12px;text-align:right;color:#475569;"]قائمة الأساتذة والأكواد:[/h3]' + codesListHtml + '[/div]' +
        '[/form][form method="post" action="/admin?session=logout"][button type="submit"]تسجيل الخروج[/button][/form][/div][/body][/html]'
      );

      return new Response(adminPage, {
        headers: panelHeaders
      });
    }
    try {
      const row = await env.DB.prepare("SELECT value FROM site_settings WHERE key = 'status'").first<{ value: string }>();
      if (row?.value === "off") {
        if (path === "/api/school") {
          return Response.json({ error: "المنصة متوقفة مؤقتًا من الإدارة." }, {
            status: 503, headers: { "Cache-Control": "private, no-store" }
          });
        }
        const offPage = h(
          '[!DOCTYPE html][html lang="ar" dir="rtl"][head][meta charset="UTF-8"][meta name="viewport" content="width=device-width, initial-scale=1.0"][title]تم الإيقاف - fasli2[/title]' +
          '[style]body{font-family:system-ui,sans-serif;display:flex;justify-content:center;align-items:center;height:100vh;margin:0;background:#f8fafc;text-align:center;padding:20px;}.box{background:white;padding:40px 24px;border-radius:20px;box-shadow:0 10px 25px rgba(0,0,0,0.08);max-width:400px;width:100%;}[/style][/head]' +
          '[body][div class="box"][div style="font-size:60px;"]⛔[/div][h1 style="color:#dc2626;"]تم إيقاف المنصة[/h1][p style="color:#64748b;font-size:18px;"]عذراً، تطبيق fasli2 متوقف حالياً من قبل الإدارة.[/p][/div][/body][/html]'
        );
        return new Response(offPage, {
          status: 503,
          headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" }
        });
      }
    } catch (e) {}

    const todayStr = new Date().toISOString().split("T")[0];
    let loginError = "";
    if (request.method === "POST" && url.pathname === "/activate-device") {
      const formData = await request.formData();
      const inputCode = formData.get("access_code")?.toString().trim().toUpperCase();
      const inputTeacherName = formData.get("teacher_name")?.toString().trim();

      if (!inputTeacherName || inputTeacherName.length < 3) {
        loginError = h('[div style="background:#fee2e2;color:#dc2626;padding:12px;border-radius:12px;margin-bottom:16px;font-weight:bold;"]⚠️ يرجى كتابة اسمك الثلاثي بشكل صحيح[/div]');
      } else if (inputCode) {
        const codeRecord = await env.DB.prepare("SELECT * FROM access_codes WHERE code = ?").bind(inputCode).first<{ code: string; status: string; expires_at: string }>();
        if (codeRecord && codeRecord.expires_at && codeRecord.expires_at < todayStr) {
          loginError = h('[div style="background:#fee2e2;color:#dc2626;padding:12px;border-radius:12px;margin-bottom:16px;font-weight:bold;"]⚠️ انتهت صلاحية اشتراك هذا الكود، يرجى التجديد مع الإدارة[/div]');
        } else if (codeRecord && codeRecord.status === "unused") {
          const deviceToken = crypto.randomUUID();
          await env.DB.prepare(
            "UPDATE access_codes SET status = 'used', device_token = ?, teacher_name = ? WHERE code = ?"
          ).bind(deviceToken, inputTeacherName, inputCode).run();

          return new Response(null, {
            status: 302,
            headers: {
              "Location": "/",
              "Set-Cookie": "fasli2_device=" + deviceToken + "; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax",
            },
          });
        } else if (codeRecord && codeRecord.status === "paused") {
          loginError = h('[div style="background:#fef3c7;color:#d97706;padding:12px;border-radius:12px;margin-bottom:16px;font-weight:bold;"]⏸️ هذا الكود موقوف مؤقتاً من قبل الإدارة[/div]');
        } else if (codeRecord && codeRecord.status === "used") {
          loginError = h('[div style="background:#fee2e2;color:#dc2626;padding:12px;border-radius:12px;margin-bottom:16px;font-weight:bold;"]❌ هذا الكود تم استخدامه مسبقاً على جهاز آخر[/div]');
        } else {
          loginError = h('[div style="background:#fee2e2;color:#dc2626;padding:12px;border-radius:12px;margin-bottom:16px;font-weight:bold;"]❌ كود الدخول غير صحيح[/div]');
        }
      }
    }
    let isAuthorized = false;
    try {
      const cookieHeader = request.headers.get("Cookie") || "";
      const match = cookieHeader.match(/fasli2_device=([^;]+)/);
      if (match && match[1]) {
        const token = match[1];
        const validDevice = await env.DB.prepare("SELECT code, expires_at FROM access_codes WHERE device_token = ? AND status = 'used'").bind(token).first<{ code: string; expires_at: string }>();
        if (validDevice) {
          const isExpired = validDevice.expires_at && validDevice.expires_at < todayStr;
          if (!isExpired) {
            isAuthorized = true;
          }
        }
      }
    } catch (e) {}

    if (!isAuthorized) {
      if (path === "/api/school") {
        return Response.json({ error: "يحتاج هذا المتصفح إلى تفعيل الجهاز. افتح فصلي وأدخل كود التفعيل." }, {
          status: 401, headers: { "Cache-Control": "private, no-store" }
        });
      }
      const waMsg = encodeURIComponent("السلام عليكم، أرجو تزويدي بكود تفعيل من الإدارة لغرض الدخول لمنصة فصلي");
      const waUrl = "https://wa.me/9647741340321?text=" + waMsg;
      const lockPage = h(
        '[!DOCTYPE html][html lang="ar" dir="rtl"][head][meta charset="UTF-8"][meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0"][title]fasli2 - تفعيل الدخول[/title]' +
        '[style]*{box-sizing:border-box;}body{font-family:system-ui,sans-serif;display:flex;justify-content:center;align-items:center;min-height:100vh;margin:0;background:#f8fafc;color:#1e293b;padding:20px;}.box{background:white;padding:32px 22px;border-radius:24px;box-shadow:0 10px 25px rgba(0,0,0,0.08);max-width:400px;width:100%;border:1px solid #e2e8f0;text-align:center;}h1{margin:8px 0;font-size:24px;}p{margin:0 0 18px;color:#64748b;font-size:16px;line-height:1.5;}input{width:100%;padding:15px;border:2px solid #cbd5e1;border-radius:14px;font-size:18px;text-align:center;margin-bottom:12px;outline:none;}.code-input{text-transform:uppercase;letter-spacing:2px;font-weight:bold;}button{width:100%;padding:16px;border:none;border-radius:14px;font-size:18px;font-weight:bold;color:white;background:#2563eb;cursor:pointer;margin-bottom:16px;}.contact-box{background:#f1f5f9;padding:16px;border-radius:16px;border:1px solid #e2e8f0;}.wa-btn{display:block;width:100%;padding:14px;background:#16a34a;color:white;text-decoration:none;border-radius:12px;font-size:17px;font-weight:bold;margin-top:10px;}.contact-bar{position:absolute;inset:0 0 auto;min-height:52px;background:#403274;color:white;display:flex;align-items:center;justify-content:center;gap:18px;padding:8px 16px;}.contact-bar a{display:inline-flex;align-items:center;gap:6px;color:white;background:#14753d;border-radius:20px;padding:6px 14px;text-decoration:none;font-weight:bold;}[/style][/head]' +
        '[body][header class="contact-bar"][strong]فصلي[/strong][a href="' + waUrl + '"][span aria-hidden="true"]💬[/span]واتساب[/a][/header][div class="box"][div style="font-size:52px;"]🔐[/div][h1]الدخول بإذن الإدارة (fasli2)[/h1][p]يرجى كتابة اسمك الثلاثي وإدخال كود التفعيل لفتح تطبيق fasli2:[/p]' +
        loginError +
        '[form method="POST" action="/activate-device"][input type="text" name="teacher_name" placeholder="اسم الأستاذ الثلاثي" required][input type="text" name="access_code" class="code-input" placeholder="كود التفعيل (مثال: F2-123456)" required][button type="submit"]تفعيل والدخول[/button][/form]' +
        '[div class="contact-box"][div style="font-size:14px;color:#475569;font-weight:bold;"]ليس لديك كود؟ تواصل مع الإدارة لطلب التفعيل:[/div]' +
        '[a href="' + waUrl + '" class="wa-btn"][span aria-hidden="true"]💬[/span] تواصل عبر واتساب[/a]' +
        '[/div][/div][/body][/html]'
      );

      return new Response(lockPage, {
        status: 401,
        headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" }
      });
    }

    let binding = ctx.props?.CONNECTORS;
    if (import.meta.env.DEV && !binding && env.CONNECTORS) {
      const preview = env.CONNECTORS;
      const expiresAt = Date.now() + 60_000;
      binding = {
        async getContext() {
          if (Date.now() >= expiresAt) return { status: "request_context_expired" };
          return preview.getContext?.() ?? { status: "binding_unavailable" };
        },
        async invoke(connectorId, actionName, args) {
          if (Date.now() >= expiresAt) {
            return { status: "request_context_expired", message: "This request has expired. Please try again." };
          }
          return preview.invoke(connectorId, actionName, args);
        },
      };
    }

    return runWithConnectorBinding(binding, () => handler.fetch(request, env, ctx));
  },
};

export default worker;
