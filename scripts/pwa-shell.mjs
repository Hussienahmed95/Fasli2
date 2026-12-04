import {build} from "esbuild";
import {readFileSync,writeFileSync,copyFileSync} from "node:fs";
import {createHash} from "node:crypto";
await build({entryPoints:["pwa/entry.tsx"],bundle:true,minify:true,jsx:"automatic",define:{"process.env.NODE_ENV":'"production"'},outfile:"public/fasli-shell.js"});
copyFileSync("app/school.css","public/fasli-shell.css");
writeFileSync("public/offline.html",'<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#51438e"><title>فصلي | مساحة المدرّس</title><link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/fasli-192.png"><link rel="stylesheet" href="/fasli-shell.css"></head><body><div id="root"></div><script defer src="/fasli-shell.js"></script></body></html>');
const files=["offline.html","fasli-shell.js","fasli-shell.css","manifest.webmanifest","desk.svg","favicon.svg","fasli-192.png","fasli-512.png","NotoSansArabic-Regular.ttf","NotoSansArabic-Bold.ttf"];
const hash=createHash("sha256");for(const f of files)hash.update(readFileSync("public/"+f));
const worker=readFileSync("pwa/worker.js","utf8");hash.update(worker);writeFileSync("public/sw.js",worker.replace('"CACHE_VERSION"',JSON.stringify("fasli-shell-"+hash.digest("hex").slice(0,14))).replace('["ASSETS"]',JSON.stringify(files.map(f=>"/"+f))));
