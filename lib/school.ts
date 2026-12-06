export type ClassRoom={id:string,name:string,stage:string,subject:string};
export type Pupil={qr?:string,id:string,c:string,name:string,phone:string,photo:string,note:string};
export type Exam={id:string,c:string,name:string,date:string,max:number,grades:Record<string,number>};
export type Homework={id:string,c:string,name:string,date:string,submitted:string[]};
export type Question={id:string,lesson:string,level:string,type:string,prompt:string,choices:string,answer:string};
export type Data={lastBackupAt?:string,periods?:import("./periods").Period[],qrScans?:Record<string,boolean>,teacher:string,school:string,limits:number[],classes:ClassRoom[],students:Pupil[],attendance:Record<string,string>,exams:Exam[],work:Homework[],behavior:{id:string,s:string,date:string,reason:string,points:number}[],schedule:{id:string,c:string,weekday:number,time:string,end:string}[],lessons:{id:string,c:string,date:string,name:string,goals:string,activities:string,tools:string,evaluation:string}[],questions:Question[],news:{id:string,c:string,date:string,text:string}[]};
export const labels=["ممتاز","جيد جدًا","جيد","مقبول","ضعيف"];
export const reasons=["مشاركة","تعاون","تميز","إزعاج","عدم إحضار الأدوات"];
export const weekdays=["الأحد","الاثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت"];
export function dateKey(d:Date){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")}
export function day(n=0){const s=new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Baghdad"});const t=new Date(s+"T12:00:00");t.setDate(t.getDate()+n);return dateKey(t)}
export function fmt(s:string,full=false){return new Date(s+"T12:00:00").toLocaleDateString("ar-IQ",full?{weekday:"long",day:"numeric",month:"long",year:"numeric"}:{day:"numeric",month:"short"})}
export function emptySchool(teacher:string):Data{
 return {teacher, school:"", limits:[90,80,70,60], classes:[], students:[], attendance:{},
  exams:[], work:[], behavior:[], schedule:[], lessons:[], questions:[], news:[]};
}
export function seed(teacher="أستاذ أحمد"):Data{
 const subjects=["الرياضيات","الفيزياء","علوم الحاسوب"],stages=["الثالث المتوسط","الرابع العلمي","الخامس العلمي"];
 const classes=subjects.map((subject,i)=>({id:"c"+i,name:stages[i]+" · أ",stage:stages[i],subject}));
 const first="علي زينب حسن مريم يوسف سارة كرار نور عمر فاطمة ياسر هبة حيدر آية عباس رقية أحمد بتول مصطفى رؤى محمد سلمى مهدي زهراء ريان شهد حسين لمى آدم يارا".split(" "),last="جاسم كريم عباس خالد حسن قاسم هاشم ناصر حميد صادق".split(" ");
 const students=first.map((name,i)=>({id:"s"+i,c:"c"+Math.floor(i/10),name:name+" "+last[i%10],phone:"",note:"",photo:""}));
 const d:Data={...emptySchool(teacher),classes,students};
 for(let k=0;k<30;k++){const date=day(-k);if(new Date(date+"T12:00:00").getDay()>=5)continue;students.forEach((s,i)=>{const v=(i*7+k*11)%31;d.attendance[date+"|"+s.id]=v<3||(i===3&&k%3===0)?"غائب":v===4?"متأخر":"حاضر"})}
 classes.forEach((c,j)=>{const ss=students.filter(s=>s.c===c.id);
 [-25,-16,-5,-2,5+j].forEach((n,i)=>{const max=i%2?50:100;d.exams.push({id:c.id+"e"+i,c:c.id,name:["اختبار الوحدة الأولى","اختبار قصير","اختبار الوحدة الثانية","اختبار تطبيقي","اختبار نهاية الوحدة"][i],date:day(n),max,grades:n>0?{}:Object.fromEntries(ss.map((s,k)=>[s.id,Math.round(max*(.49+((i*7+k*11+j*3)%50)/100))]))})});
 [-8,-2,3+j].forEach((n,i)=>d.work.push({id:c.id+"w"+i,c:c.id,name:["تدريبات الدرس الأول","تطبيقات الوحدة الثانية","مراجعة الفصل"][i],date:day(n),submitted:ss.filter((s,k)=>k<(n<0?8-i:3)).map(s=>s.id)}));
 ss.forEach((s,k)=>d.behavior.push({id:"b"+s.id,s:s.id,date:day(-k),reason:reasons[k%5],points:k%5<3?1:-1}));
 [j,(j+2)%5].forEach((weekday,i)=>d.schedule.push({id:c.id+"p"+i,c:c.id,weekday,time:["08:00","09:00","10:00"][j],end:["08:45","09:45","10:45"][j]}));
 });
 const qs=[["الجبر","اختيار من متعدد","ما قيمة س في ٢س = ١٠؟","٣، ٥، ٧","٥"],["الهندسة","صح وخطأ","مجموع زوايا المثلث يساوي ١٨٠ درجة.","","صح"],["الحركة","مقالي","عرّف السرعة المتوسطة.","","المسافة الكلية مقسومة على الزمن الكلي."],["الشبكات","اختيار من متعدد","أي جهاز يربط شبكات مختلفة؟","الموجّه، المبدّل، الطابعة","الموجّه"],["الطاقة","صح وخطأ","الجول وحدة قياس الطاقة.","","صح"],["الاحتمالات","مقالي","ما احتمال ظهور وجه محدد عند رمي نرد منتظم؟","","١ من ٦"],["الكهرباء","اختيار من متعدد","ما وحدة قياس التيار؟","فولت، أمبير، أوم","أمبير"],["الذاكرة","صح وخطأ","تحتفظ ذاكرة RAM بمحتواها عند فصل الطاقة.","","خطأ"],["الجبر","مقالي","حل المعادلة س + ٧ = ١٢.","","س = ٥"],["البرمجة","مقالي","ما فائدة التكرار في الخوارزمية؟","","تنفيذ تعليمات عدة مرات وفق شرط أو عدد محدد."]];
 d.questions=qs.map(([lesson,type,prompt,choices,answer],i)=>({id:"q"+i,lesson,type,prompt,choices,answer,level:["سهل","متوسط","صعب"][i%3]}));return d
}
export function grade(d:Data,s:Pupil,from="",to=day()){const e=d.exams.filter(e=>e.c===s.c&&e.date>=from&&e.date<=to&&Number.isFinite(e.grades[s.id]));const total=e.reduce((a,e)=>a+e.grades[s.id],0),max=e.reduce((a,e)=>a+e.max,0);return {total,max,pct:max?100*total/max:null}}
export function level(d:Data,p:number|null){return p===null?"غير مرصود":labels[d.limits.findIndex(x=>p>=x)]||"ضعيف"}
export function avg(values:(number|null)[]){const ns=values.filter((x):x is number=>x!==null);return ns.length?ns.reduce((a,b)=>a+b)/ns.length:null}
export function percent(p:number|null){return p===null?"—":Math.round(p)+"٪"}
export function yearStart(){const y=Number(day().slice(0,4));return (Number(day().slice(5,7))<9?y-1:y)+"-09-01"}
