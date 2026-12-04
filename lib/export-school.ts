import {zipSync,strToU8} from "fflate";
import type {Data} from "./school";
export function exportWorkbook(d:Data){
 const c=(id:string)=>d.classes.find(x=>x.id===id)?.name||id,s=(id:string)=>d.students.find(x=>x.id===id)?.name||id;
 const sheets:Record<string,(string|number)[][]>={
 "الإعدادات":[["المدرس","المدرسة","ممتاز","جيد جدًا","جيد","مقبول"],[d.teacher,d.school,...d.limits]],
 "الفصول":[["الفصل","المرحلة","المادة"],...d.classes.map(x=>[x.name,x.stage,x.subject])],
 "الطلاب":[["الاسم","الفصل","الواتساب","الملاحظات"],...d.students.map(x=>[x.name,c(x.c),x.phone,x.note])],
 "حصص الحضور":[["التاريخ","الوقت","الفصل","الحصة","الطالب","الحضور","حالة الحصة"],...(d.periods||[]).flatMap(p=>p.roster.map(id=>[p.date,p.time,c(p.room),p.title,s(id),p.marks[id]||"بانتظار التسجيل",p.closed?"معتمدة":"مفتوحة"]))],
 "الحضور":[["التاريخ","الطالب","الحالة"],...Object.entries(d.attendance).map(([k,v])=>[k.split("|")[0],s(k.split("|")[1]),v])],
 "الدرجات":[["الفصل","الاختبار","التاريخ","النهائية","الطالب","الدرجة"],...d.exams.flatMap(x=>d.students.filter(p=>p.c===x.c).map(p=>[c(x.c),x.name,x.date,x.max,p.name,x.grades[p.id]??""]))],
 "الواجبات":[["الفصل","الواجب","التسليم","الطالب","الحالة"],...d.work.flatMap(x=>d.students.filter(p=>p.c===x.c).map(p=>[c(x.c),x.name,x.date,p.name,x.submitted.includes(p.id)?"سلّم":"لم يسلّم"]))],
 "السلوك":[["الطالب","السبب","التاريخ","النقاط"],...d.behavior.map(x=>[s(x.s),x.reason,x.date,x.points])],
 "الجدول":[["الفصل","اليوم (الأحد ٠)","من","إلى"],...d.schedule.map(x=>[c(x.c),x.weekday,x.time,x.end])],
 "التحضير":[["الفصل","الدرس","التاريخ","الأهداف","الأنشطة","الوسائل","التقييم"],...d.lessons.map(x=>[c(x.c),x.name,x.date,x.goals,x.activities,x.tools,x.evaluation])],
 "الأسئلة":[["الدرس","الصعوبة","النوع","السؤال","الخيارات","الإجابة"],...d.questions.map(x=>[x.lesson,x.level,x.type,x.prompt,x.choices,x.answer])],
 "الإعلانات":[["الفصل","التاريخ","النص"],...d.news.map(x=>[c(x.c),x.date,x.text])]
 };
 const esc=(x:string|number)=>String(x).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
 const files:Record<string,Uint8Array>={},add=(k:string,s:string)=>files[k]=strToU8('<?xml version="1.0" encoding="UTF-8"?>'+s);
 const main="http://schemas.openxmlformats.org/spreadsheetml/2006/main",rel="http://schemas.openxmlformats.org/officeDocument/2006/relationships",pkg="http://schemas.openxmlformats.org/package/2006/relationships",ns=Object.keys(sheets);
 add("[Content_Types].xml",'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'+ns.map((_,i)=>'<Override PartName="/xl/worksheets/sheet'+i+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join("")+'</Types>');
 add("_rels/.rels",'<Relationships xmlns="'+pkg+'"><Relationship Id="r" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>');
 add("xl/workbook.xml",'<workbook xmlns="'+main+'" xmlns:r="'+rel+'"><sheets>'+ns.map((n,i)=>'<sheet name="'+esc(n)+'" sheetId="'+(i+1)+'" r:id="r'+i+'"/>').join("")+'</sheets></workbook>');
 add("xl/_rels/workbook.xml.rels",'<Relationships xmlns="'+pkg+'">'+ns.map((_,i)=>'<Relationship Id="r'+i+'" Type="'+rel+'/worksheet" Target="worksheets/sheet'+i+'.xml"/>').join("")+'</Relationships>');
 ns.forEach((n,i)=>add("xl/worksheets/sheet"+i+".xml",'<worksheet xmlns="'+main+'"><sheetViews><sheetView rightToLeft="1" workbookViewId="0"/></sheetViews><sheetData>'+sheets[n].map(row=>'<row>'+row.map(v=>typeof v==="number"?'<c><v>'+v+'</v></c>':'<c t="inlineStr"><is><t>'+esc(v)+'</t></is></c>').join("")+'</row>').join("")+'</sheetData></worksheet>'));
 const url=URL.createObjectURL(new Blob([new Uint8Array(zipSync(files)).buffer],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));const a=document.createElement("a");a.href=url;a.download="فصلي.xlsx";a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
}
