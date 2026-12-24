// 写真の文字読み取り（PP-OCRv6 small を端末の中で動かす）。画像の座標は {x,y}、行は「読む向き u」と「行が進む向き v」で扱う
ort.env.wasm.numThreads=1;ort.env.logLevel='error';
let det,rec,dict;
const DET=1440,SRC=2600,med=a=>{const s=[...a].sort((x,y)=>x-y);return s[s.length>>1]||0},sum=a=>a.reduce((x,y)=>x+y,0);
onmessage=async({data:d})=>{try{
  if(d.type==='init'){ort.env.wasm.wasmBinary=d.wasm;const o={executionProviders:['wasm'],graphOptimizationLevel:'all'};det=await ort.InferenceSession.create(new Uint8Array(d.det),o);rec=await ort.InferenceSession.create(new Uint8Array(d.rec),o);dict=['',...d.dict.split('\n'),' '];postMessage({id:d.id,ok:true})}
  else postMessage({id:d.id,ok:true,...await read(d.img,p=>postMessage({id:d.id,p}))})
}catch(e){postMessage({id:d.id,err:String(e?.message||e)})}};
function turn(img,q,max){const s=Math.min(1,max/Math.max(img.width,img.height)),w=Math.round(img.width*s),h=Math.round(img.height*s),c=new OffscreenCanvas(q%2?h:w,q%2?w:h),g=c.getContext('2d',{willReadFrequently:true});g.imageSmoothingQuality='high';g.translate(c.width/2,c.height/2);g.rotate(q*Math.PI/2);g.drawImage(img,-w/2,-h/2,w,h);return c}
function tensor(c,pad=0){const{width:w,height:h}=c,W=Math.max(w,pad),p=c.getContext('2d').getImageData(0,0,w,h).data,n=W*h,f=new Float32Array(3*n);
  for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i+=4){const k=y*W+x;f[k]=p[i+2]/127.5-1;f[k+n]=p[i+1]/127.5-1;f[k+2*n]=p[i]/127.5-1}return new ort.Tensor('float32',f,[1,3,h,W])}
async function run(s,t){const o=(await s.run({x:t}))[s.outputNames[0]];t.dispose?.();return o}
// 文字のかたまりを見つけて、傾いた長方形で囲む
async function find(src){
  const k=Math.min(DET/Math.max(src.width,src.height),Math.max(1,736/Math.min(src.width,src.height))),r=v=>Math.max(32,Math.round(v*k/32)*32),W=r(src.width),H=r(src.height),c=new OffscreenCanvas(W,H),g=c.getContext('2d',{willReadFrequently:true});g.imageSmoothingQuality='high';g.drawImage(src,0,0,W,H);
  const o=await run(det,tensor(c)),P=o.data,on=new Uint8Array(W*H),out=[],fx=src.width/W,fy=src.height/H;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(P[y*W+x]>.3){const i=y*W+x;on[i]=1;if(x+1<W)on[i+1]=1;if(y+1<H){on[i+W]=1;if(x+1<W)on[i+W+1]=1}}
  const st=[];for(let i=0;i<on.length;i++)if(on[i]===1){on[i]=2;st.push(i);const row=new Map();let s=0,n=0;
    while(st.length){const j=st.pop(),x=j%W,y=(j-x)/W;s+=P[j];n++;const e=row.get(y);if(!e)row.set(y,[x,x]);else{if(x<e[0])e[0]=x;if(x>e[1])e[1]=x}
      for(let b=-1;b<2;b++)for(let a=-1;a<2;a++){const X=x+a,Y=y+b;if(X<0||Y<0||X>=W||Y>=H)continue;const q=Y*W+X;if(on[q]===1){on[q]=2;st.push(q)}}}
    if(n<12||s/n<.5)continue;const b=rect([...row].flatMap(([y,[a,z]])=>[[a*fx,y*fy],[z*fx,y*fy]]));if(b.w<3||b.h<3)continue;
    const d=b.w*b.h*1.6/(2*(b.w+b.h));b.w+=2*d;b.h+=2*d;out.push(b)}
  o.dispose?.();return out}
function rect(pts){pts.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);const cr=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]),half=p=>{const h=[];for(const q of p){while(h.length>1&&cr(h.at(-2),h.at(-1),q)<=0)h.pop();h.push(q)}h.pop();return h},hull=[...half(pts),...half([...pts].reverse())];let best=null;
  for(let i=0;i<hull.length;i++){const a=hull[i],b=hull[(i+1)%hull.length],l=Math.hypot(b[0]-a[0],b[1]-a[1]);if(!l)continue;let x=(b[0]-a[0])/l,y=(b[1]-a[1])/l;if(Math.abs(y)>Math.abs(x))[x,y]=[-y,x];if(x<0){x=-x;y=-y}
    let u0=1/0,u1=-1/0,v0=1/0,v1=-1/0;for(const p of hull){const u=p[0]*x+p[1]*y,v=-p[0]*y+p[1]*x;u0=Math.min(u0,u);u1=Math.max(u1,u);v0=Math.min(v0,v);v1=Math.max(v1,v)}
    const A=(u1-u0)*(v1-v0);if(!best||A<best.A){const u=(u0+u1)/2,v=(v0+v1)/2;best={A,x,y,cx:u*x-v*y,cy:u*y+v*x,w:u1-u0,h:v1-v0}}}
  return best||{x:1,y:0,cx:0,cy:0,w:0,h:0}}
// 1行を読む。縦長の行は、上から下が左から右になるように回す
async function line(src,b){const tall=b.h/b.w>=1.5;b.tall=tall;b.len=tall?b.h:b.w;b.th=tall?b.w*1.12:b.h;b.ux=tall?-b.y:b.x;b.uy=tall?b.x:b.y;const e=tall?.3*b.th:0;b.len+=e;const s=48/b.th,w=Math.max(8,Math.min(4800,Math.ceil(b.len*s))),c=new OffscreenCanvas(w,48),g=c.getContext('2d',{willReadFrequently:true});g.imageSmoothingQuality='high';
  g.setTransform(b.ux*s,-b.uy*s,b.uy*s,b.ux*s,w/2-(b.cx*b.ux+b.cy*b.uy+e/2)*s,24-(-b.cx*b.uy+b.cy*b.ux)*s);g.drawImage(src,0,0);
  const o=await run(rec,tensor(c,320)),[,T,C]=o.dims,D=o.data;let last=0,t='',q=0,n=0;for(let i=0;i<T;i++){let m=0,v=-1;for(let j=0,k=i*C;j<C;j++,k++)if(D[k]>v){v=D[k];m=j}if(m&&m!==last){t+=dict[m]??'';q+=v;n++}last=m}
  o.dispose?.();b.text=t.trim().replace(/(?<=[ぁ-んァ-ヴー一-龠」）])°/g,'。');b.score=n?q/n:0;return b}
async function read(img,prog){
  const attempt=async q=>{const src=turn(img,q,SRC),boxes=(await find(src)).sort((a,b)=>Math.max(b.w,b.h)-Math.max(a.w,a.h)),top=boxes.slice(0,5);for(const b of top)await line(src,b);return{src,boxes,q,fit:top.length?sum(top.map(b=>b.score*b.text.length))/Math.max(1,sum(top.map(b=>b.text.length))):0}};
  let a=await attempt(0);prog(.1);if(a.boxes.length&&a.fit<.75)for(const q of[2,1,3]){const b=await attempt(q);if(b.fit>a.fit+.05)a=b;if(a.fit>=.85)break}
  let i=0;for(const b of a.boxes){if(b.text===undefined)await line(a.src,b);prog(.1+.9*++i/a.boxes.length)}
  const ok=a.boxes.filter(b=>b.text&&b.score>=.5),n=sum(ok.map(b=>b.text.length));return{text:layout(ok),conf:n?sum(ok.map(b=>b.score*b.text.length))/n:0,turned:a.q}}
// 読む順に並べる（縦書きは右の行から、段組みは段ごと）
function layout(bs){if(!bs.length)return'';const L=t=>sum(bs.filter(b=>b.tall===t).map(b=>b.len)),V=L(true)>L(false),main=bs.filter(b=>b.tall===V&&b.len>2*b.th),ref=main.length?main:bs,ang=med(ref.map(b=>Math.atan2(b.uy,b.ux))),ux=Math.cos(ang),uy=Math.sin(ang),th=med(ref.map(b=>b.th));
  for(const b of bs){const U=[],W=[];for(const i of[-1,1])for(const j of[-1,1]){const x=b.cx+i*b.w/2*b.x-j*b.h/2*b.y,y=b.cy+i*b.w/2*b.y+j*b.h/2*b.x;U.push(x*ux+y*uy);W.push(-x*uy+y*ux)}b.u0=Math.min(...U);b.u1=Math.max(...U);b.v0=Math.min(...W);b.v1=Math.max(...W);b.v=(b.v0+b.v1)/2}
  bs=bs.filter(b=>!(b.th<.72*th&&/^[ぁ-んァ-ヴー\s]+$/.test(b.text)&&bs.some(o=>o!==b&&o.th>.8*th&&o.u0<b.u1&&o.u1>b.u0&&Math.abs(o.v-b.v)<1.5*th))); // ふりがな
  return blocks(bs,th).map(b=>para(b,th)).filter(Boolean).join('\n\n')}
function blocks(bs,th){if(bs.length>=6){const s=[...bs].sort((a,b)=>a.u0-b.u0);let e=s[0].u1;for(let i=1;i<s.length;i++){if(s[i].u0-e>1.2*th&&i>2&&s.length-i>2){const A=s.slice(0,i),B=s.slice(i),r=x=>[Math.min(...x.map(b=>b.v0)),Math.max(...x.map(b=>b.v1))],[a0,a1]=r(A),[b0,b1]=r(B);if(Math.min(a1,b1)-Math.max(a0,b0)>.5*Math.min(a1-a0,b1-b0))return[...blocks(A,th),...blocks(B,th)]}e=Math.max(e,s[i].u1)}}return[bs]}
function para(bs,th){const ls=[];for(const b of[...bs].sort((a,b)=>a.v-b.v)){const l=ls.findLast(l=>Math.abs(l.v-b.v)<.5*th&&l.b.every(o=>Math.min(o.u1,b.u1)-Math.max(o.u0,b.u0)<.3*th));if(l){l.b.push(b);l.v=sum(l.b.map(x=>x.v))/l.b.length}else ls.push({v:b.v,b:[b]})}
  for(const l of ls){l.b.sort((a,b)=>a.u0-b.u0);l.u0=l.b[0].u0;l.u1=l.b.at(-1).u1;l.t=l.b.map((b,i)=>(i&&(b.u0-l.b[i-1].u1>1.2*th||/\w$/.test(l.b[i-1].text)&&/^\w/.test(b.text))?' ':'')+b.text).join('')}
  const N=ls.length,wide=Math.max(...ls.map(l=>l.u1-l.u0)),full=ls.map((l,i)=>l.u1-l.u0>.7*wide&&[ls[i-1],ls[i+1]].every(o=>!o||l.u1>o.u1-2*th)),flow=N>2&&full.slice(0,-1).filter(Boolean).length/(N-1)>=.6,pitch=med(ls.slice(1).map((l,i)=>l.v-ls[i].v));let t='';
  ls.forEach((l,i)=>{if(i){const p=ls[i-1],far=l.v-p.v>1.8*pitch,cont=flow&&full[i-1]&&!far&&l.u0-p.u0<.7*th&&!/^([・･●○■□◆※*\-]|[\d①-⑳]+[.)、．）])/.test(l.t);t+=cont?(/[A-Za-z,]$/.test(p.t)&&/^[A-Za-z]/.test(l.t)?' ':''):far&&N>2?'\n\n':'\n'}t+=l.t});return t}
