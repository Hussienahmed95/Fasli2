import teacherSchema from "../../../drizzle/0001_swift_colossus.sql?raw";
import {syncSchool} from "../../../lib/supabase-school";
import {backupFile,backupData} from "../../../lib/backup";
import {env} from "cloudflare:workers";
import {scanPeriod} from "../../../lib/periods";
import {provisionQr,scanAttendance,prefix} from "../../../lib/student-qr";
import {seed,type Data} from "../../../lib/school";
const cookie="__Host-fasli",age=60*60*24*14,enc=new TextEncoder();
const hex=(a:ArrayBuffer)=>Array.from(new Uint8Array(a),n=>n.toString(16).padStart(2,"0")).join("");
const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)).buffer);
const hash=async(s:string)=>hex(await crypto.subtle.digest("SHA-256",enc.encode(s)));
async function verify(pass:string,salt:string){const key=await crypto.subtle.importKey("raw",enc.encode(pass),"PBKDF2",false,["deriveBits"]);return hex(await crypto.subtle.deriveBits({name:"PBKDF2",salt:enc.encode(salt),iterations:100000,hash:"SHA-256"},key,256))}
function reply(data:unknown,status=200,session?:string){const headers=new Headers({"cache-control":"private,no-store"});if(session!==undefined)headers.set("Set-Cookie",cookie+"="+session+"; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age="+(session?age:0));return Response.json(data,{status,headers})}
const token=(r:Request)=>r.headers.get("cookie")?.split(/;\s*/).find(v=>v.startsWith(cookie+"="))?.slice(cookie.length+1)||"";
async function identity(r:Request){return env.DB!.prepare("SELECT t.id,t.records,t.revision FROM teachers t JOIN teacher_sessions s ON t.id=s.teacher WHERE s.digest=? AND s.expires>?").bind(await hash(token(r)),Date.now()).first<{id:string,records:string,revision:number}>()}
async function ledger(r:Request){
 for(let retry=0;retry<5;retry++){
  const t=await identity(r);if(!t)return null;
  const data:Data=JSON.parse(t.records);
  if(data.students.every(s=>s.qr))return {...t,data};
  provisionQr(data,data);
  const changed=await env.DB!.prepare("UPDATE teachers SET records=?,revision=revision+1 WHERE id=? AND revision=?").bind(JSON.stringify(data),t.id,t.revision).run();
  if(changed.meta.changes)return {...t,data,revision:t.revision+1};
 }
 throw Error("Concurrent teacher updates");
}
let teacherSchemaReady = false;

async function serveSchool(request: Request, handle: (request: Request) => Promise<Response>) {
 try {
  if (!teacherSchemaReady) {
   const db = env.DB;
   if (!db) throw new Error("Missing D1 binding");
   const statements = teacherSchema.split("--> statement-breakpoint").map(sql => db.prepare(sql.trim()));
   await db.batch(statements);
   teacherSchemaReady = true;
  }
  return await handle(request);
 } catch {
  console.error("Teacher API failed while accessing school data", request.method);
  return reply({error:"تعذّر الوصول إلى سجلات المدرّسين. حاول مجددًا بعد قليل."},503);
 }
}

export function GET(r: Request) { return serveSchool(r, readSchool); }
export function POST(r: Request) { return serveSchool(r, updateSchool); }

async function readSchool(r:Request){
 const t=await ledger(r);if(!t)return reply({authenticated:false},401);
 const pending=()=>reply({owner:t.id,data:t.data,revision:t.revision,cloudPending:true});
 try{
  const secret=(env as unknown as {FASLI_SYNC_SECRET?:string}).FASLI_SYNC_SECRET;
  if(!secret)return pending();
  const next=await syncSchool(secret,t.id,t.revision,t.data);
  if(!next)return pending();
  if(JSON.stringify(next.students)!==JSON.stringify(t.data.students)||Object.keys({...next.attendance,...t.data.attendance}).some(k=>next.attendance[k]!==t.data.attendance[k])){
   if(!backupData.safeParse(next).success)return pending();
   const saved=await env.DB!.prepare("UPDATE teachers SET records=?,revision=revision+1 WHERE id=? AND revision=?").bind(JSON.stringify(next),t.id,t.revision).run();
   if(!saved.meta.changes)return pending();
   return reply({owner:t.id,data:next,revision:t.revision+1});
  }
  return reply({owner:t.id,data:t.data,revision:t.revision});
 }catch{return pending()}
}
async function updateSchool(r:Request){
 const db=env.DB!,origin=r.headers.get("origin");if(origin&&origin!==new URL(r.url).origin)return reply({},403);
 if(!r.headers.get("content-type")?.includes("application/json"))return reply({},415);
 const raw=await r.text();if(raw.length>900000)return reply({error:"امتلأت مساحة السجل. قلّل حجم الصور."},413);
 let b;try{b=JSON.parse(raw)}catch{return reply({},400)}if(!b||typeof b!=="object")return reply({},400);
 if(b.action==="logout"){await db.prepare("DELETE FROM teacher_sessions WHERE digest=?").bind(await hash(token(r))).run();return reply({},200,"")}
 if(b.action==="scan"){
  if(typeof b.code!=="string"||!b.code.startsWith(prefix)||b.code.length>120||typeof b.room!=="string"||typeof b.late!=="boolean"||!/^\d{4}-\d{2}-\d{2}$/.test(b.date)||!Number.isFinite(Date.parse(b.date))||new Date(b.date).toISOString().slice(0,10)!==b.date)return reply({error:"رمز أو تاريخ غير صالح."},400);
  for(let attempt=0;attempt<5;attempt++){
   const t=await ledger(r);if(!t)return reply({error:"سجّل الدخول لحفظ الحضور."},401);
   if(b.owner&&b.owner!==t.id)return reply({error:"تخص المسحة حسابًا آخر."},403);
   const outcome=b.period?scanPeriod(t.data,b.period,b.code,b.late,b.correctClosed===true):scanAttendance(t.data,b.code,b.room,b.date,b.late);
   if(!outcome.recorded)return reply({...outcome,data:t.data,revision:t.revision});
   const saved=await db.prepare("UPDATE teachers SET records=?,revision=revision+1 WHERE id=? AND revision=?").bind(JSON.stringify(t.data),t.id,t.revision).run();
   if(saved.meta.changes)return reply({...outcome,data:t.data,revision:t.revision+1});
  }
  return reply({error:"السجل مشغول، أعد تمرير البطاقة."},409);
 }
 if(b.action==="restore"){
  const t=await identity(r);if(!t||b.owner!==t.id)return reply({error:"تحقّق من حساب المدرّس."},403);
  if(!Number.isSafeInteger(b.revision))return reply({error:"إصدار السجل غير صالح."},400);
  const parsed=backupFile.safeParse(b.file);if(!parsed.success)return reply({error:"ملف غير صالح."},400);
  const next=parsed.data.data;next.lastBackupAt=parsed.data.exportedAt;
  for(const p of next.students)if(!p.qr||parsed.data.owner!==t.id)p.qr=crypto.randomUUID();
  const a=await db.prepare("UPDATE teachers SET records=?,revision=revision+1 WHERE id=? AND revision=?").bind(JSON.stringify(next),t.id,b.revision).run();
  return a.meta.changes?reply({data:next,revision:t.revision+1}):reply({error:"تغيّر السجل أثناء الاستعادة. راجع النسخة وأعد التأكيد."},409)
 }
 if(b.action==="save"){const t=await identity(r);if(!t)return reply({},401);if(b.owner&&b.owner!==t.id)return reply({},403);if(!Number.isSafeInteger(b.revision)||!backupData.safeParse(b.data).success)return reply({error:"راجع سجلات الفصل، بعض القيم غير صالحة للحفظ."},400);
 provisionQr(b.data,JSON.parse(t.records));
 const a=await db.prepare("UPDATE teachers SET records=?,revision=revision+1 WHERE id=? AND revision=?").bind(JSON.stringify(b.data),t.id,b.revision).run();return a.meta.changes?reply({data:b.data,revision:t.revision+1}):reply({error:"تغيّر السجل في نافذة أخرى. حدّث الصفحة قبل الحفظ."},409)}
 if(!["login","register"].includes(b.action))return reply({},400);
 const email=String(b.email||"").trim().toLowerCase(),pass=b.password;if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254||typeof pass!=="string"||pass.length<8||pass.length>256)return reply({error:"أدخل بريدًا صحيحًا وكلمة سر من ٨ إلى ٢٥٦ حرفًا."},400);
 const now=Date.now(),bucket=await hash((r.headers.get("cf-connecting-ip")||"local")+":"+Math.floor(now/600000));
 const quota=await db.prepare("INSERT INTO auth_attempts(bucket,count,expires) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET count=count+1 RETURNING count").bind(bucket,now+600000).first<{count:number}>();if(quota&&quota.count>45)return reply({error:"محاولات كثيرة. حاول بعد عشر دقائق."},429);
 let id:string;
 if(b.action==="register"){id=crypto.randomUUID();const salt=random(),v=await verify(pass,salt);const seeded=seed(String(b.name||"المدرس").trim().slice(0,90)||"المدرس");provisionQr(seeded);const a=await db.prepare("INSERT OR IGNORE INTO teachers(id,email,salt,verifier,records) VALUES(?,?,?,?,?)").bind(id,email,salt,v,JSON.stringify(seeded)).run();if(!a.meta.changes)return reply({error:"تعذّر إنشاء الحساب بهذا البريد."},409)}
 else{const t=await db.prepare("SELECT id,salt,verifier FROM teachers WHERE email=?").bind(email).first<{id:string,salt:string,verifier:string}>();const v=await verify(pass,t?.salt||"fasli-auth-dummy");if(!t||v!==t.verifier)return reply({error:"البريد أو كلمة السر غير صحيحة."},401);id=t.id}
 const session=random();await db.batch([db.prepare("DELETE FROM teacher_sessions WHERE expires<=?").bind(now),db.prepare("DELETE FROM auth_attempts WHERE expires<=?").bind(now),db.prepare("INSERT INTO teacher_sessions(digest,teacher,expires) VALUES(?,?,?)").bind(await hash(session),id,now+age*1000)]);return reply({success:true},200,session)
}
