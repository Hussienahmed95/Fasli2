import type {Data} from "./school";
import {cardValue,prefix} from "./student-qr";
const statuses:Record<string,string>={"حاضر":"present","غائب":"absent","متأخر":"late"};
const arabic=new Map(Object.entries(statuses).map(([a,b])=>[b,a]));
type Row={full_name:string,class_name:string,barcode:string};
type Payload={students:Record<string,Row>,marks:Record<string,string>};
export function projectRoster(data:Data):Payload{
 const rooms=new Map(data.classes.map(c=>[c.id,c.name]));
 const students=Object.fromEntries(data.students.map(s=>[s.id,{full_name:s.name,class_name:rooms.get(s.c)||"",barcode:cardValue(s)}]));
 return {students,marks:Object.fromEntries(Object.entries(data.attendance).filter(([key])=>Object.hasOwn(students,key.slice(11))).map(([key,status])=>[key,statuses[status]]))};
}
export function importRoster(data:Data,cloud:Payload){
 const next=structuredClone(data),known=new Map(next.students.map(s=>[s.id,s]));
 next.students=next.students.filter(s=>Object.hasOwn(cloud.students,s.id));
 for(const [id,row] of Object.entries(cloud.students)){
  const old=known.get(id);
  let room=next.classes.find(c=>c.id===old?.c&&c.name===row.class_name)||next.classes.find(c=>c.name===row.class_name);
  if(!room){room={id:crypto.randomUUID(),name:row.class_name,stage:"",subject:""};next.classes.push(room)}
  const student=old||{id,c:room.id,name:"",note:"",photo:"",phone:"",qr:""};
  if(!row.barcode?.startsWith(prefix)||!/^\w{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(row.barcode.slice(prefix.length)))throw Error("barcode");
  student.c=room.id;student.name=row.full_name;student.qr=row.barcode.slice(prefix.length);
  if(!old)next.students.push(student);
 }
 next.attendance=Object.fromEntries(Object.entries(cloud.marks).map(([k,v])=>{
  const status=arabic.get(v);if(!status)throw Error("status");return [k,status];
 }));
 return next;
}
export async function syncSchool(secret:string,owner:string,revision:number,data:Data){
 const res=await fetch("https://fqjtesramkfeshavizeb.supabase.co/rest/v1/rpc/fasli_sync",{method:"POST",signal:AbortSignal.timeout(10000),
  headers:{"content-type":"application/json",apikey:"sb_publishable_5jTUAGVP3Na9h3xNC2TspQ_ZqH57uvw"},
  body:JSON.stringify({p_secret:secret,p_owner:owner,p_revision:revision,p_payload:projectRoster(data)})});
 if(!res.ok)throw Error(String(res.status));
 const cloud=await res.json() as Payload&{stale?:boolean};
 return cloud.stale?null:importRoster(data,cloud);
}
