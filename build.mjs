// node build.mjs → docs/ に出力（事前に npm install）
import fs from'fs';import zlib from'zlib';
const r=f=>fs.readFileSync(new URL(f,import.meta.url)),V='node_modules/',safe=s=>s.toString().replaceAll('</script','<\\/script');
// 埋め込みデータを渡すと言語名の代わりに中身を使う不具合の修正
const worker=r(V+'tesseract.js/dist/worker.min.js').toString().replace(/\.data(\}\)+\.join\("\+"\))/,'.code$1');if(!/\.code\}\)+\.join\("\+"\)/.test(worker))throw Error('worker patch failed');
const data=(id,b)=>`<script type="text/plain" id="${id}">${b}</script>\n`;
const icon='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#ffd93b"/><path d="M20 22 44 18 38 46Z" fill="none" stroke="#c91f2b" stroke-width="4"/><g fill="#17171a"><circle cx="20" cy="22" r="7"/><circle cx="44" cy="18" r="7"/><circle cx="38" cy="46" r="7"/></g></svg>');
const put=(h,k,v)=>h.replace(k,()=>v);let h=r('src/index.html').toString();
h=put(h,'<!--HEAD-->',`<link rel="icon" href="${icon}">\n<script>if(location.protocol==='https:'){for(const[r,f]of[['manifest','manifest.json'],['apple-touch-icon','icon.png']]){const l=document.createElement('link');l.rel=r;l.href=f;document.head.append(l)}}</script>`);
h=put(h,'/*CSS*/',r('src/style.css'));
h=put(h,'<!--DATA-->',data('d-core',zlib.gzipSync(r(V+'tesseract.js-core/tesseract-core-simd-lstm.wasm.js'),{level:9}).toString('base64'))+data('d-worker',safe(worker))+['jpn','jpn_vert'].map(l=>data('d-'+l,r(`${V}@tesseract.js-data/${l}/4.0.0_best_int/${l}.traineddata.gz`).toString('base64'))).join('')+`<script>${safe(r(V+'tesseract.js/dist/tesseract.min.js'))}</script>`);
h=put(h,'/*APP*/',r('src/think.js')+'\n'+r('src/lookup.js')+'\n'+r('src/train.js')+'\n'+r('src/app.js'));
fs.mkdirSync(new URL('docs',import.meta.url),{recursive:true});const w=(f,c)=>fs.writeFileSync(new URL('docs/'+f,import.meta.url),c);
w('index.html',h);
w('manifest.json',JSON.stringify({name:'あたまのメモ',short_name:'あたまのメモ',lang:'ja',start_url:'./index.html',display:'standalone',share_target:{action:'./index.html',method:'GET',params:{title:'title',text:'text',url:'url'}},background_color:'#ffd93b',theme_color:'#ffd93b',icons:[{src:'icon.png',sizes:'512x512',type:'image/png'}]}));
w('sw.js',`const C='memo-${Date.now()}',F=['./','index.html','manifest.json','icon.png'];
self.oninstall=e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting()));
self.onactivate=e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C&&x.startsWith('memo-')).map(x=>caches.delete(x)))).then(()=>self.clients.claim()));
self.onfetch=e=>{if(e.request.method==='GET')e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request)))};`);
fs.copyFileSync(new URL('src/icon.png',import.meta.url),new URL('docs/icon.png',import.meta.url));console.log((h.length/1e6).toFixed(1)+'MB');
