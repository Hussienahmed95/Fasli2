import type {Data} from "./school";

// Merge the fields edited on this device onto the current server record.
// Objects in collections have stable IDs; membership arrays contain student IDs.
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
function merge(base:unknown,local:unknown,remote:unknown):unknown{
 if(same(base,local))return remote;
 if(same(base,remote)||same(local,remote)||local===undefined)return local;
 if(Array.isArray(local)&&Array.isArray(remote)&&(Array.isArray(base)||base===undefined)){
  const before=Array.isArray(base)?base:[];
  if([...before,...local,...remote].every(x=>record(x)&&typeof x.id==="string")){
   const byId=(a:Record<string,unknown>[])=>new Map(a.map(x=>[x.id,x]));
   const b=byId(before),l=byId(local),r=byId(remote);
   return [...new Set([...r.keys(),...l.keys()])].map(k=>merge(b.get(k),l.get(k),r.get(k))).filter(x=>x!==undefined)
  }
  if([...before,...local,...remote].every(x=>typeof x==="string"))return [...new Set([...remote.filter(x=>!before.includes(x)||local.includes(x)),...local.filter(x=>!before.includes(x))])];
 }
 if(record(local)&&record(remote)&&(record(base)||base===undefined)){
  const b=record(base)?base:{},out:Record<string,unknown>=Object.create(null);
  for(const k of new Set([...Object.keys(b),...Object.keys(local),...Object.keys(remote)])){const value=merge(b[k],local[k],remote[k]);if(value!==undefined)out[k]=value}
  return out;
 }
 return local;
}
export const mergeData=(base:Data,local:Data,remote:Data)=>merge(base,local,remote) as Data;
export type Snapshot={base:Data,data:Data,revision:number,pending:number};
let database:Promise<IDBDatabase>|undefined;
function db(){return database??=new Promise<IDBDatabase>((resolve,reject)=>{const q=indexedDB.open("fasli-offline-v1",1);q.onupgradeneeded=()=>q.result.createObjectStore("teachers");q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)})}
export async function mutate(owner:string,fn:(s:Snapshot|undefined)=>Snapshot|undefined){const database=await db();return new Promise<Snapshot|undefined>((resolve,reject)=>{
 const t=database.transaction("teachers","readwrite"),store=t.objectStore("teachers"),q=store.get(owner);let next:Snapshot|undefined;
 q.onsuccess=()=>{try{next=fn(q.result);if(next)store.put(next,owner);else store.delete(owner)}catch{t.abort()}};
 t.oncomplete=()=>resolve(next);t.onabort=t.onerror=()=>reject(t.error||Error("storage"));
})}
export async function cached(owner:string){const database=await db();return new Promise<Snapshot|undefined>((resolve,reject)=>{const q=database.transaction("teachers").objectStore("teachers").get(owner);q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)})}
export function acceptRemote(s:Snapshot|undefined,data:Data,revision:number):Snapshot{
 if(s&&revision<s.revision)return s;
 return {base:data,data:s?.pending?mergeData(s.base,s.data,data):data,revision,pending:s?.pending||0};
}
export function acknowledge(s:Snapshot|undefined,sent:Snapshot,data:Data,revision:number):Snapshot{
 if(s&&s.revision>=revision)return s;
 const pending=Math.max(0,(s?.pending||0)-sent.pending);
 return {base:data,data:pending&&s?mergeData(sent.data,s.data,data):data,revision,pending};
}
