import {day,type Data} from "./school";
import {cardValue} from "./student-qr";

export type Mark="حاضر"|"متأخر"|"غائب";
export type Period={id:string,room:string,date:string,title:string,time:string,closed:boolean,roster:string[],marks:Record<string,Mark>};
export function currentSlot(d:Data,now=new Date()){
 const clock=now.toLocaleTimeString("en-GB",{timeZone:"Asia/Baghdad",hour:"2-digit",minute:"2-digit"});
 const weekday=new Date(now.toLocaleDateString("en-CA",{timeZone:"Asia/Baghdad"})+"T12:00:00").getDay();
 return d.schedule.find(x=>x.weekday===weekday&&x.time<=clock&&clock<x.end);
}
export function newPeriod(d:Data,room:string,title:string,time:string):Period{
 return {id:crypto.randomUUID(),room,date:day(),title,time,closed:false,roster:d.students.filter(s=>s.c===room).map(s=>s.id),marks:{}};
}
export function markPeriod(d:Data,p:Period,student:string,mark:Mark){
 p.marks[student]=mark;
 const marks=(d.periods||[]).filter(x=>x.room===p.room&&x.date===p.date).map(x=>x.marks[student]);
 d.attendance[p.date+"|"+student]=marks.includes("حاضر")?"حاضر":marks.includes("متأخر")?"متأخر":"غائب";
}
export function scanPeriod(d:Data,period:string,code:string,late:boolean,correctClosed=false){
 const p=d.periods?.find(x=>x.id===period),s=d.students.find(x=>cardValue(x)===code);
 if(!p||!s||!p.roster.includes(s.id))return {recorded:false,message:"البطاقة لا تخص طالبًا في هذه الحصّة."};
 if(p.marks[s.id]==="حاضر"||p.marks[s.id]==="متأخر")return {recorded:false,message:s.name+" · مسجّل مسبقًا في هذه الحصّة"};
 if(p.closed&&!correctClosed)return {recorded:false,message:"اعتُمد غياب هذه الحصّة. راجع سجلها.",blocked:true};
 markPeriod(d,p,s.id,late?"متأخر":"حاضر");
 return {recorded:true,message:s.name+" · "+p.marks[s.id]};
}
export function finishPeriod(d:Data,p:Period){for(const id of p.roster)if(!p.marks[id])markPeriod(d,p,id,"غائب");p.closed=true}
export type Queued={owner:string,period:string,room:string,date:string,code:string,late:boolean};
export function queueKey(q:Queued){return "fasli-queue/"+q.owner+"/"+q.period+"/"+q.code}
export function queued(owner:string):Queued[]{
 if(!owner)return [];
 return Object.keys(localStorage).filter(k=>k.startsWith("fasli-queue/"+owner+"/")).map(k=>JSON.parse(localStorage.getItem(k)!) as Queued);
}
