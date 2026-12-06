"use client";
import {useEffect,useState} from "react";
type Prompt=Event&{prompt:()=>Promise<void>,userChoice:Promise<{outcome:string}>};
export function canInstall(){
 try{return window.isSecureContext && window.top===window.self && ["fasli2.hussienahmedhh95.workers.dev", "fosooli-classroom-hub.sapphiregrant8.chatgpt.site"].includes(location.hostname) && !!navigator.serviceWorker}catch{return false}
}
export default function InstallApp(){const [prompt,P]=useState<Prompt|null>(null),[done,D]=useState(false),[hint,H]=useState(false);
 useEffect(()=>{if(canInstall())void navigator.serviceWorker.register("/sw.js",{scope:"/"}).catch(()=>{});D(matchMedia("(display-mode: standalone)").matches);
 const capture=(e:Event)=>{e.preventDefault();P(e as Prompt)},installed=()=>{D(true);P(null)};
 window.addEventListener("beforeinstallprompt",capture);window.addEventListener("appinstalled",installed);return()=>{window.removeEventListener("beforeinstallprompt",capture);window.removeEventListener("appinstalled",installed)}},[]);
 if(done)return null;return <div className="install-app"><button className="text" onClick={async()=>{if(!prompt){H(!hint);return}await prompt.prompt();await prompt.userChoice;P(null)}}>تثبيت فصلي على الجهاز</button>{hint&&<p>من قائمة المتصفح اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية». على آيفون افتح قائمة المشاركة في Safari.</p>}</div>
}
