// npm install のあと node build.mjs
//   docs/ … 公開版（写真の読み取り部品は docs/ocr/ に分ける）  dist/ … 全部入りの1ファイル版
import fs from'fs';import zlib from'zlib';import crypto from'crypto';
const U=f=>new URL(f,import.meta.url),r=f=>fs.readFileSync(U(f)),w=(f,c)=>fs.writeFileSync(U(f),c),put=(h,k,v)=>{if(!h.includes(k))throw Error(k);return h.replace(k,()=>v)};
const O='node_modules/onnxruntime-web/dist/';
let ort=r(O+'ort.wasm.bundle.min.mjs').toString().replace(/\/\/# sourceMappingURL.*/,'');const ex=ort.match(/export\{([^}]*)\};?\s*$/);if(!ex)throw Error('ort export');
// ファイルを直接開いたときはモジュール形式のWorkerが使えないため、ふつうのスクリプトに直す
ort=ort.slice(0,ex.index).replaceAll('import.meta.url','self.location.href')+'const ort={'+ex[1].split(',').map(x=>x.split(' as ')).map(([a,b])=>`${b}:${a}`).join(',')+'};\n';
const P={'engine.js':Buffer.from('(()=>{'+ort+'\n{\n'+r('src/ocr.worker.js')+'\n}})();'),'dict.txt':r('ocr/dict.txt'),'ort.wasm.gz':zlib.gzipSync(r(O+'ort-wasm-simd-threaded.wasm'),{level:9}),'det.onnx.gz':r('ocr/det.onnx.gz'),'rec.onnx.gz':r('ocr/rec.onnx.gz')};
const size=Object.values(P).reduce((a,b)=>a+b.length,0),ver='memo-ocr-'+crypto.createHash('sha256').update(Buffer.concat(Object.values(P))).digest('hex').slice(0,10);
const K=r('kotoba/kotoba.gz'),kver='memo-kotoba-'+crypto.createHash('sha256').update(K).digest('hex').slice(0,10);
const icon='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#ffd93b"/><path d="M20 22 44 18 38 46Z" fill="none" stroke="#c91f2b" stroke-width="4"/><g fill="#17171a"><circle cx="20" cy="22" r="7"/><circle cx="44" cy="18" r="7"/><circle cx="38" cy="46" r="7"/></g></svg>');
let h=r('src/index.html').toString();
h=put(h,'<!--HEAD-->',`<link rel="icon" href="${icon}">\n<script>if(location.protocol==='https:'){for(const[r,f]of[['manifest','manifest.json'],['apple-touch-icon','icon.png']]){const l=document.createElement('link');l.rel=r;l.href=f;document.head.append(l)}}</script>`);
h=put(h,'/*CSS*/',r('src/style.css'));
h=put(h,'/*APP*/',r('src/think.js')+'\n'+r('src/lookup.js')+'\n'+r('src/deep.js')+'\n'+r('src/train.js')+'\n'+put(put(put(r('src/app.js').toString(),'/*SIZE*/0',size),'/*OCRV*/',ver),'/*KOTV*/',kver));
for(const d of['docs/ocr','docs/kotoba','dist'])fs.mkdirSync(U(d),{recursive:true});
const page=put(h,'<!--DATA-->','');w('docs/index.html',page);for(const n in P)w('docs/ocr/'+n,P[n]);w('docs/kotoba/kotoba.gz',K);
w('dist/あたまのメモ.html',put(h,'<!--DATA-->',Object.entries({...P,'kotoba.gz':K}).map(([n,b])=>`<script type="text/plain" id="d-${n}">${b.toString('base64')}</script>`).join('\n')));
w('docs/manifest.json',JSON.stringify({name:'あたまのメモ',short_name:'あたまのメモ',lang:'ja',start_url:'./index.html',display:'standalone',share_target:{action:'./index.html',method:'GET',params:{title:'title',text:'text',url:'url'}},background_color:'#ffd93b',theme_color:'#ffd93b',icons:[{src:'icon.png',sizes:'512x512',type:'image/png'}]}));
w('docs/sw.js',`const C='memo-${crypto.createHash('sha256').update(page).digest('hex').slice(0,10)}',OCR='${ver}',KOT='${kver}',F=['./','index.html','manifest.json','icon.png'];
self.oninstall=e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting()));
self.onactivate=e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C&&x!==OCR&&x!==KOT&&x.startsWith('memo-')).map(x=>caches.delete(x)))).then(()=>self.clients.claim()));
self.onfetch=e=>{const q=e.request;if(q.method!=='GET')return;e.respondWith(caches.match(q,{ignoreSearch:true}).then(r=>r||fetch(q).then(n=>{const p=new URL(q.url).pathname,s=p.includes('/ocr/')?OCR:p.includes('/kotoba/')?KOT:'';if(n.ok&&s){const c=n.clone();e.waitUntil(caches.open(s).then(k=>k.put(q,c)).catch(()=>{}))}return n})))};`);
fs.copyFileSync(U('src/icon.png'),U('docs/icon.png'));console.log('公開版',(page.length/1e3|0)+'KB + 部品',((size+K.length)/1e6).toFixed(1)+'MB');
