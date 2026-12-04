import {z} from "zod";
const s=z.string(),id=s.min(1),date=s.regex(/^\d{4}-\d{2}-\d{2}$/),mark=z.enum(["حاضر","غائب","متأخر"]),num=z.number().finite();
const map=<T extends z.ZodType>(value:T)=>z.record(s,value);
const room={id,c:id},named={...room,name:s},dated={...named,date};
export const backupData=z.object({
 teacher:s,school:s,lastBackupAt:s.datetime().optional(),
 limits:z.array(num.min(0).max(100)).length(4).refine(v=>v.every((x,i)=>i===0||x<v[i-1])),
 classes:z.array(z.object({id,name:s,subject:s,stage:s})).min(1),
 students:z.array(z.object({...named,qr:s.uuid().optional(),phone:s,photo:s,note:s})),
 attendance:map(mark),qrScans:map(z.boolean()).optional(),
 exams:z.array(z.object({...dated,max:num.positive(),grades:map(num)})),
 work:z.array(z.object({...dated,submitted:z.array(id)})),
 behavior:z.array(z.object({id,s:id,date,reason:s,points:num})),
 schedule:z.array(z.object({...room,weekday:num.int().min(0).max(6),time:s,end:s})),
 lessons:z.array(z.object({...dated,goals:s,activities:s,tools:s,evaluation:s})),
 questions:z.array(z.object({id,lesson:s,level:s,type:s,prompt:s,choices:s,answer:s})),
 news:z.array(z.object({...room,date,text:s})),
 periods:z.array(z.object({id,room:id,date,title:s,time:s,closed:z.boolean(),roster:z.array(id),marks:map(mark)})).optional()
}).superRefine((d,ctx)=>{
 const classes=new Set(d.classes.map(c=>c.id)),students=new Map(d.students.map(p=>[p.id,p.c]));
 const invalid=()=>ctx.addIssue({code:"custom",message:"السجلات أو المعرّفات المرتبطة بها غير صالحة"});
 for(const list of [d.classes,d.students,d.exams,d.work,d.schedule,d.lessons,d.news,d.questions,d.behavior,d.periods||[]])if(new Set(list.map(r=>r.id)).size!==list.length)invalid();
 for(const x of [...d.students,...d.exams,...d.work,...d.lessons,...d.schedule,...d.news])if(!classes.has(x.c))invalid();
 for(const e of d.exams)for(const [k,v] of Object.entries(e.grades))if(students.get(k)!==e.c||v<0||v>e.max)invalid();
 for(const w of d.work)if(w.submitted.some(i=>students.get(i)!==w.c))invalid();
 for(const x of d.behavior)if(!students.has(x.s))invalid();
 for(const h of d.periods||[])if(!classes.has(h.room)||h.roster.some(i=>!students.has(i))||Object.keys(h.marks).some(i=>!h.roster.includes(i)))invalid();
 for(const k of Object.keys(d.attendance))if(!/^\d{4}-\d{2}-\d{2}\|/.test(k)||!students.has(k.slice(11)))invalid();
});
export const backupFile=z.object({format:z.literal("fasli-backup"),version:z.literal(1),exportedAt:s.datetime(),owner:id,data:backupData});
