"use client";
import {useEffect,useMemo,useRef,useState} from "react";
import decoder from "jsqr";
import makeQr from "qrcode-generator";
import {Camera,Download,Printer,Send,X} from "lucide-react";
import {cardValue,type ScanResult} from "../lib/student-qr";
import {fmt,type Pupil} from "../lib/school";

function matrix(student:Pupil){
 const qr=makeQr(0,"M");
 qr.addData(cardValue(student));
 qr.make();
 return qr;
}
export function QrImage({student}:{student:Pupil}){
 const image=useMemo(()=>{
  const qr=matrix(student),n=qr.getModuleCount();
  const outline:string[]=[];
  for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(qr.isDark(y,x))outline.push("M"+(x+4)+" "+(y+4)+"h1v1h-1z");
  return {path:outline.join(""),size:n+8};
 },[student.id,student.qr]);
 return <svg className="qr-image" role="img" aria-label={"رمز حضور "+student.name} viewBox={"0 0 "+image.size+" "+image.size} shapeRendering="crispEdges"><rect width="100%" height="100%" fill="white"/><path d={image.path} fill="black"/></svg>;
}
function png(student:Pupil){
 const qr=matrix(student),n=qr.getModuleCount(),unit=16,canvas=document.createElement("canvas");canvas.width=canvas.height=(n+8)*unit;
 const g=canvas.getContext("2d")!;g.fillStyle="white";g.fillRect(0,0,canvas.width,canvas.height);g.fillStyle="black";
 for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(qr.isDark(y,x))g.fillRect((x+4)*unit,(y+4)*unit,unit,unit);
 return new Promise<File>((resolve,reject)=>canvas.toBlob(b=>b?resolve(new File([b],student.name+"-QR.png",{type:"image/png"})):reject(Error()),"image/png"));
}
function download(f:File){const a=document.createElement("a");a.href=URL.createObjectURL(f);a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),15000)}
export function ProfileQr({student,notify,chat}:{student:Pupil,notify:(s:string)=>void,chat:()=>void}){
 const [file,F]=useState<File|null>(null),[fallback,B]=useState(false);
 useEffect(()=>{let active=true;F(null);B(false);png(student).then(f=>{if(active)F(f)}).catch(()=>notify("تعذّر تجهيز صورة الرمز."));return()=>{active=false}},[student.id,student.qr,student.name]);
 async function share(){if(!navigator.onLine){notify("المشاركة عبر واتساب تحتاج إلى اتصال بالإنترنت. يمكنك تحميل الصورة الآن.");return}if(!file)return;
 if(navigator.canShare?.({files:[file]})){try{await navigator.share({files:[file],title:"بطاقة حضور "+student.name});return}catch(e){if((e as Error).name==="AbortError")return}}
 download(file);B(true);
 }
 return <section className="profile-qr"><h3>رمز حضور الطالب</h3><QrImage student={student}/><div className="bar"><button type="button" className="btn" disabled={!file} onClick={()=>file&&download(file)}><Download size={15}/>تحميل PNG</button><button type="button" className="btn" disabled={!file} onClick={share}><Send size={15}/>مشاركة عبر واتساب</button></div>{fallback&&<p>نُزّلت صورة الرمز. <button type="button" className="text" onClick={chat}>افتح محادثة الطالب</button> وأرفق الصورة.</p>}</section>;
}
export function CardSheet({students,room,teacher,school,close}:{students:Pupil[],room:string,teacher:string,school:string,close:()=>void}){
 return <div className="qr-sheet"><style>{'@page{size:A4 portrait;margin:10mm}'}</style><div className="sectionhead noprint"><div><h1>بطاقات حضور الفصل</h1><p>{room} · {students.length} بطاقات · A4</p></div><div className="bar"><button className="primary" disabled={!students.length} onClick={()=>window.print()}><Printer size={16}/>طباعة</button><button className="btn" onClick={close}>العودة إلى الطلاب</button></div></div>
 {Array.from({length:Math.ceil(students.length/10)},(_,i)=><section className="qr-page" key={i}>{students.slice(i*10,i*10+10).map(s=><article className="qr-card" key={s.id}><QrImage student={s}/><div><small>{school||"فصلي"}</small><h3>{s.name}</h3><p>{room}</p><p>{teacher}</p></div></article>)}</section>)}{!students.length&&<p>أضف طلابًا إلى الفصل لطباعة بطاقاتهم.</p>}</div>;
}
export function audioForScan(){try{const a=new AudioContext();void a.resume().catch(()=>{});return a}catch{return null}}
function chime(a:AudioContext|null){if(!a||a.state!=="running")return;const o=a.createOscillator(),g=a.createGain();o.frequency.value=740;g.gain.setValueAtTime(.045,a.currentTime);g.gain.exponentialRampToValueAtTime(.001,a.currentTime+.13);o.connect(g);g.connect(a.destination);o.start();o.stop(a.currentTime+.14)}
export function Scanner({room,date,audio,scan,close,summary,finish}:{finish?:()=>void,summary?:string,room:string,date:string,audio:AudioContext|null,scan:(code:string,late:boolean)=>Promise<ScanResult>,close:()=>void}){
 const video=useRef<HTMLVideoElement>(null),late=useRef(false),cb=useRef(scan);cb.current=scan;
 const [isLate,L]=useState(false),[error,E]=useState(""),[result,R]=useState<ScanResult|null>(null),[retry,T]=useState(0);
 useEffect(()=>{return()=>{if(audio&&audio.state!=="closed")void audio.close().catch(()=>{})}},[audio]);
 useEffect(()=>{
  let stop=false,stream:MediaStream|undefined,timer:ReturnType<typeof setTimeout>|undefined,last="",at=0;
  function halt(){stop=true;clearTimeout(timer);stream?.getTracks().forEach(t=>t.stop())}
  async function start(){try{
   if(!navigator.mediaDevices?.getUserMedia)throw Error("تحتاج الكاميرا إلى اتصال HTTPS أو تشغيل محلي على الجهاز.");
   if(stop)return;
   stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"},width:{ideal:1280},height:{ideal:720}},audio:false});
   if(stop||!video.current){halt();return}const v=video.current;v.srcObject=stream;await v.play();
   const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d",{willReadFrequently:true});if(!ctx)throw Error("تعذّر تشغيل قارئ الصور.");
   async function frame(){if(stop)return;
    try{if(v.readyState>=2&&v.videoWidth){
     const scale=Math.min(1,800/Math.max(v.videoWidth,v.videoHeight)),w=Math.round(v.videoWidth*scale),h=Math.round(v.videoHeight*scale);
     if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
     ctx!.drawImage(v,0,0,w,h);const code=decoder(ctx!.getImageData(0,0,w,h).data,w,h,{inversionAttempts:"dontInvert"})?.data;
     if(code&&(code!==last||Date.now()-at>1800)){last=code;const outcome=await cb.current(code,late.current);at=Date.now();if(!stop){R(outcome);if(outcome.recorded)chime(audio)}}else if(code)at=Date.now();
    }}catch{if(!stop){R({recorded:false,message:"تعذّر الحفظ. أعد تمرير البطاقة."});last=""}}
    if(!stop)timer=setTimeout(frame,110);
   }
   void frame();
  }catch(e){const visible=!stop;halt();if(visible){const name=(e as Error).name;E(name==="NotAllowedError"?"اسمح باستخدام الكاميرا من إعدادات الموقع ثم أعد المحاولة.":name==="NotFoundError"?"لم نعثر على كاميرا متصلة بالجهاز.":name==="NotReadableError"?"الكاميرا مشغولة. أغلق التطبيق الذي يستخدمها ثم أعد المحاولة.":(e as Error).message||"تعذّر تشغيل الكاميرا.")}}}
  void start();return halt;
 },[retry,audio]);
 return <div className="overlay"><section className="dialog scanner" role="dialog" aria-modal="true" aria-label="مسح الحضور بالكاميرا" onKeyDown={e=>{if(e.key==="Escape")close()}}><div className="sectionhead"><h2>ماسح الحضور</h2><button autoFocus className="icon" aria-label="إغلاق الكاميرا" onClick={close}><X size={18}/></button></div><p>{room} · {fmt(date,true)}</p>{summary&&<p className="chip">{summary}</p>}{error?<div className="scan-error" role="alert"><p>{error}</p><button className="btn" onClick={()=>{E("");T(retry+1)}}><Camera size={16}/>إعادة المحاولة</button></div>:<div className="viewfinder"><video ref={video} muted playsInline autoPlay/><span/></div>}<label className="late-toggle"><input type="checkbox" role="switch" checked={isLate} onChange={e=>{late.current=e.target.checked;L(e.target.checked)}}/>تسجيل المسح كـ متأخر</label><div className={"scan-result "+(result?.recorded?"positive":"")} aria-live="polite">{result?.message||"وجّه الكاميرا نحو رمز الطالب داخل الإطار."}</div>{finish&&<button className="btn" onClick={finish}>إنهاء الحصّة ومراجعة الغياب</button>}</section></div>;
}
