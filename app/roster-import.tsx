"use client";
import read from "read-excel-file";
import {useState} from "react";
import type {Pupil} from "../lib/school";
const normalize=(v:string)=>v.trim().replace(/[\u064B-\u065F\u0640]/g,"").replace(/\s+/g," ").toLowerCase();
export function readRoster(rows:unknown[][],existing:Pupil[]){
 const text=(v:unknown)=>String(v??"").trim();
 const header=(rows[0]||[]).map(v=>normalize(text(v)));
 const col=header.findIndex(x=>["الاسم","اسم الطالب","الطالب","name","student name"].includes(x));
 if(col<0)throw Error("اكتب «اسم الطالب» في صف العناوين بالورقة الأولى.");
 const phone=header.findIndex(x=>["واتساب","الواتساب","رقم واتساب","الهاتف","phone"].includes(x));
 const seen=new Set(existing.map(s=>normalize(s.name)));
 return rows.slice(1).filter(r=>text(r[col])).map(r=>{const name=text(r[col]),key=normalize(name),duplicate=seen.has(key);seen.add(key);return {name,phone:text(r[phone]),duplicate}});
}
export function RosterImport({room,existing,commit,close}:{room:string,existing:Pupil[],commit:(rows:{name:string,phone:string}[])=>Promise<boolean>,close:()=>void}){
 const [rows,R]=useState<ReturnType<typeof readRoster>>([]),[msg,M]=useState(""),[busy,B]=useState(false);
 const fresh=rows.filter(r=>!r.duplicate);
 return <div className="overlay"><section className="dialog" role="dialog" aria-label="استيراد الطلاب"><h2>استيراد طلاب الفصل</h2><p>{room} · اختر ملف XLSX يحتوي على عمود «اسم الطالب». عمود «رقم واتساب» اختياري.</p><input type="file" accept=".xlsx" disabled={busy} onChange={async e=>{const file=e.target.files?.[0];if(!file)return;B(true);R([]);M("");try{const data=readRoster(await read(file),existing);R(data);if(!data.length)M("لم نجد أسماء في الملف.")}catch(err){M(err instanceof Error?err.message:"تعذّرت قراءة الملف")}finally{B(false)}}}/>
 {rows.length>0&&<><p>{fresh.length} جديد · {rows.length-fresh.length} مكرر</p><div className="import-list">{rows.map((r,i)=><p key={i}>{r.name} · {r.duplicate?"مكرر — سيُتخطّى":"جاهز للإضافة"}</p>)}</div></>}
 {msg&&<p role="alert">{msg}</p>}<div className="bar"><button className="primary" disabled={busy||!fresh.length} onClick={async()=>{B(true);try{if(await commit(fresh))close()}finally{B(false)}}}>اعتماد الاستيراد</button><button className="btn" onClick={close}>إغلاق</button></div></section></div>
}
