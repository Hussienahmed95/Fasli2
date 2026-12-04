export const statuses=["قيد التخطيط","قيد التنفيذ","مكتملة"];
export const types=["تحضير","واجب","امتحان","متابعة"];
export type Task={id:string,title:string,detail:string,project:string,status:number,kind:string,due:string,assignee:string};
export type Student={id:string,name:string,section:string};
export type Exam={id:string,name:string,max:number};
export type State={projects:string[],tasks:Task[],students:Student[],attendance:Record<string,string>,exams:Exam[],grades:Record<string,number>};
export function day(offset=0){const d=new Date();d.setDate(d.getDate()+offset);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")}
export const blank=():State=>({projects:["الفصل الدراسي الأول"],tasks:[],students:[],attendance:{},exams:[],grades:{}});
export function sample():State{
 const s=blank();s.students=["سارة أحمد","علي حسن","مريم خالد","يوسف محمد","نور حيدر","زينب كريم","عمر سامي","حسن عباس"].map((name,i)=>({id:String(i),name,section:i%2?"الشعبة ب":"الشعبة أ"}));
 s.exams=[{id:"e1",name:"اختبار الرياضيات الأول",max:100}];s.students.forEach((a,i)=>{s.attendance[day()+":"+a.id]=i===7?"غائب":"حاضر";s.grades["e1:"+a.id]=[98,92,95,88,90,87,94,82][i]});
 s.tasks=[["تحضير درس المعادلات","إعداد الأمثلة والأنشطة الصفية",0,0,2],["إعداد أسئلة الاختبار","مراجعة مفردات الوحدة الثانية",0,2,4],["تصحيح واجبات الرياضيات","مراجعة حلول تمارين الفصل الأول",1,1,0],["متابعة سجل الحضور","تحديث حضور الشعب الدراسية",1,3,1],["توزيع خطة الفصل","مشاركة الخطة الدراسية مع الطلاب",2,0,-1],["رصد درجات الاختبار","إدخال نتائج الاختبار الأول",2,2,-2]].map(([title,detail,status,kind,offset],i)=>({id:"t"+i,title:String(title),detail:String(detail),status:Number(status),kind:types[Number(kind)],due:day(Number(offset)),project:s.projects[0],assignee:["أحمد","مريم","علي"][i%3]}));return s;
}
