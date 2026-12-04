"use client";
import {useState,useEffect} from "react";
import {CalendarClock,ScanLine,ClipboardCheck} from "lucide-react";
import {currentSlot,newPeriod,finishPeriod,markPeriod,type Period,type Mark} from "../lib/periods";
import {fmt,type Data} from "../lib/school";
export function StartPeriod({data,initial,save,close}:{data:Data,initial:string,save:(p:Period)=>Promise<void>,close:()=>void}){
 const slot=currentSlot(data),[room,C]=useState(slot?.c||initial),[title,T]=useState(""),[busy,B]=useState(false);
 const now=new Date().toLocaleTimeString("en-GB",{timeZone:"Asia/Baghdad",hour:"2-digit",minute:"2-digit"});
 return <div className="overlay"><section className="dialog" role="dialog" aria-label="بدء حصة"><h2>بدء حصّة</h2><p>{slot?"الفصل المقترح حسب جدولك الآن":"اختر الفصل قبل بدء تسجيل الحضور."}</p><form onSubmit={async e=>{e.preventDefault();B(true);try{await save(newPeriod(data,room,title.trim()||"حصّة "+now,now))}finally{B(false)}}}><label>الفصل<select value={room} onChange={e=>C(e.target.value)}>{data.classes.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>عنوان الحصّة (اختياري)<input value={title} onChange={e=>T(e.target.value)} placeholder={"حصّة "+now} maxLength={100}/></label><div className="bar"><button className="primary" disabled={busy||!data.students.some(s=>s.c===room)}>بدء تسجيل الحضور</button><button type="button" className="btn" onClick={close}>إلغاء</button></div></form></section></div>
}
export function PeriodPanel({d,p,update,scan,pending,reviewNow}:{reviewNow:boolean,d:Data,p:Period,update:(fn:(n:Data)=>void)=>Promise<boolean>,scan:()=>void,pending:number}){
 const [review,R]=useState(false),[wait,B]=useState(false);
 useEffect(()=>{if(reviewNow)R(true)},[reviewNow]);
 function change(fn:(data:Data,period:Period)=>void){return update(n=>fn(n,n.periods!.find(x=>x.id===p.id)!))}
 const people=p.roster.map(id=>d.students.find(s=>s.id===id)).filter(s=>!!s);
 const unmarked=p.roster.filter(id=>!p.marks[id]);
 return <section className="panel"><div className="sectionhead"><div><h3>{p.title}</h3><p>{fmt(p.date)} · {p.time} · {p.closed?"اعتمد الغياب":"حصّة مفتوحة"}</p></div>{!p.closed&&<div className="bar"><button className="primary" onClick={scan}><ScanLine size={16}/>مسح البطاقات</button><button className="btn" onClick={()=>R(!review)}><ClipboardCheck size={16}/>{review?"كل الطلاب":"إنهاء الحصّة ومراجعة الغياب"}</button></div>}</div>
 <p className="period-count">{counts(p)}{pending>0&&" · "+pending+" بانتظار المزامنة"}</p>
 {review&&!p.closed&&<p>راجع الأسماء أدناه. عند الاعتماد سيُسجّل الغياب لكل طالب ما زال بانتظار التسجيل.</p>}
 <div className="scroll"><table><thead><tr><th>الطالب</th><th>حالة الحصّة</th></tr></thead><tbody>{people.filter(s=>p.closed||!review||!p.marks[s.id]).map(s=><tr key={s.id}><td>{s.name}</td><td>{p.closed?p.marks[s.id]:<div className="seg">{(["حاضر","متأخر","غائب"] as Mark[]).map(m=><button key={m} className={p.marks[s.id]===m?"sel":""} onClick={()=>change((n,h)=>markPeriod(n,h,s.id,m))}>{m}</button>)}</div>}</td></tr>)}</tbody></table></div>
 {review&&!p.closed&&<button className="primary" disabled={!!pending||wait} onClick={async()=>{B(true);try{if(await change(finishPeriod))R(false)}finally{B(false)}}}>اعتماد الحصّة وتسجيل غياب المتبقين ({unmarked.length})</button>}</section>
}
export function counts(p:Period){const m=Object.values(p.marks);return m.filter(x=>x==="حاضر").length+" حاضر · "+m.filter(x=>x==="متأخر").length+" متأخر · "+m.filter(x=>x==="غائب").length+" غائب · "+(p.roster.length-m.length)+" بانتظار التسجيل"}
