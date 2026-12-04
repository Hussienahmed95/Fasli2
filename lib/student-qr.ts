import type {Data,Pupil} from "./school";
export const prefix="fasli:student:v1:";
export type ScanResult={message:string,recorded:boolean};
export function cardValue(s:Pupil){return prefix+(s.qr||"demo-"+s.id)}
export function provisionQr(data:Data,previous?:Data){
 const existing=new Map(previous?.students.map(s=>[s.id,s.qr]));
 for(const student of data.students)student.qr=existing.get(student.id)||(/^[0-9a-f-]{36}$/i.test(student.qr||"")?student.qr:undefined)||crypto.randomUUID();
 data.qrScans={...previous?.qrScans,...data.qrScans};
}
export function scanAttendance(data:Data,code:string,room:string,date:string,late:boolean):ScanResult{
 const student=data.students.find(s=>s.c===room&&cardValue(s)===code);
 if(!student)return {recorded:false,message:"الرمز لا يخص طالبًا في الفصل المحدد."};
 const key=date+"|"+student.id,current=data.attendance[key];
 if(data.qrScans?.[key]||current==="حاضر"||current==="متأخر")return {recorded:false,message:student.name+" · مسجّل مسبقًا لهذا اليوم"};
 data.attendance[key]=late?"متأخر":"حاضر";
 (data.qrScans??={})[key]=true;
 return {recorded:true,message:student.name+" · "+data.attendance[key]};
}
