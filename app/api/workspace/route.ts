import {z} from "zod";
const str=z.string().max(2000);
const stateSchema=z.object({projects:z.array(str).min(1),tasks:z.array(z.object({id:str,title:str,detail:str,project:str,status:z.number().int().min(0).max(2),kind:str,due:str,assignee:str})),students:z.array(z.object({id:str,name:str,section:str})),attendance:z.record(str,str),exams:z.array(z.object({id:str,name:str,max:z.number().positive()})),grades:z.record(str,z.number().nonnegative())});
const command=z.discriminatedUnion("action",[z.object({action:z.literal("create"),name:z.string().trim().min(1).max(100)}),z.object({action:z.literal("join"),code:str}),z.object({action:z.literal("save"),id:str,version:z.number().int().nonnegative(),state:stateSchema})]);
import {env} from "cloudflare:workers";
import {getChatGPTUser} from "../../chatgpt-auth";
import {blank,sample} from "../../../lib/classroom";
const out=(data:unknown,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
async function create(user:string,name:string,label:string,home=false){
 const id=home?"home-"+user:crypto.randomUUID();const db=env.DB!;
 await db.batch([db.prepare("INSERT OR IGNORE INTO teams(id,name,owner,invite,data) VALUES(?,?,?,?,?)").bind(id,label,user,crypto.randomUUID(),JSON.stringify(home?sample():blank())),db.prepare("INSERT OR IGNORE INTO members(team,person,name) VALUES(?,?,?)").bind(id,user,name)]);return id;
}
export async function GET(req:Request){
 const u=await getChatGPTUser();if(!u)return out({error:"سجّل الدخول للمتابعة"},401);
 const db=env.DB!;const home="home-"+u.userId;const id=new URL(req.url).searchParams.get("id")||home;
 if(id===home&&!await db.prepare("SELECT id FROM teams WHERE id=?").bind(id).first())await create(u.userId,u.displayName,"صفي النموذجي",true);
 const row=await db.prepare("SELECT t.* FROM teams t JOIN members m ON m.team=t.id WHERE t.id=? AND m.person=?").bind(id,u.userId).first();
 if(!row)return out({error:"لا تملك صلاحية دخول الفريق"},403);
 const teams=(await db.prepare("SELECT t.id,t.name FROM teams t JOIN members m ON m.team=t.id WHERE m.person=? ORDER BY t.name").bind(u.userId).all()).results;
 const people=(await db.prepare("SELECT name FROM members WHERE team=?").bind(id).all()).results;
 return out({id,name:row.name,invite:u.userId===row.owner?row.invite:null,version:row.version,state:JSON.parse(String(row.data)),teams,people,me:u.displayName});
}
export async function POST(req:Request){
 const u=await getChatGPTUser();if(!u)return out({},401);
 if(req.headers.get("origin")&&req.headers.get("origin")!==new URL(req.url).origin)return out({},403);
 const parsed=command.safeParse(await req.json().catch(()=>null));if(!parsed.success)return out({error:"البيانات المدخلة غير صالحة"},400);const b=parsed.data;const db=env.DB!;
 if(b.action==="create"&&typeof b.name==="string"&&b.name.trim().length>0&&b.name.length<=100)return out({id:await create(u.userId,u.displayName,b.name.trim())});
 if(b.action==="join"){const t=await db.prepare("SELECT id FROM teams WHERE invite=?").bind(String(b.code).trim()).first();if(!t)return out({error:"رمز الدعوة غير صحيح"},404);await db.prepare("INSERT OR IGNORE INTO members(team,person,name) VALUES(?,?,?)").bind(t.id,u.userId,u.displayName).run();return out({id:t.id})}
 if(b.action!=="save"||!b.state||!Array.isArray(b.state.tasks)||!Array.isArray(b.state.students)||!Array.isArray(b.state.projects)||!Array.isArray(b.state.exams)||!b.state.attendance||!b.state.grades)return out({},400);
 const json=JSON.stringify(b.state);if(json.length>800000)return out({error:"تجاوزت سعة مساحة الفريق"},413);
 const r=await db.prepare("UPDATE teams SET data=?,version=version+1 WHERE id=? AND version=? AND EXISTS(SELECT 1 FROM members WHERE team=teams.id AND person=?)").bind(json,b.id,b.version,u.userId).run();
 return r.meta.changes?out({version:b.version+1}):out({error:"تغيّرت بيانات الفريق. أعد المحاولة بعد التحديث."},409);
}
