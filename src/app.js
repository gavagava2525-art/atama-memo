const $=i=>document.getElementById(i),esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const KINDS=['似てる','つづき','変化','反対','原因と結果','手がかり','壁','くり返し','裏づけ','同じもと','具体例','そのほか'],TENSE={past:'過去のこと',now:'いま',future:'これから'};
let memos=[],links=[],books=[],db,net={R:new Map(),pairs:[],topics:[],flows:[]},tab='write',filter='all',query='',topic='',shots=[],audios=[],usedVoice=false,cur=null,sel=null,urls=[];
const pref={get(k,d){try{return JSON.parse(localStorage.getItem('memo.'+k))??d}catch{return d}},set(k,v){try{localStorage.setItem('memo.'+k,JSON.stringify(v))}catch{}}};

/* ---- 保存 ---- */
const openDb=()=>new Promise((ok,ng)=>{const r=indexedDB.open('atama-memo',2);r.onupgradeneeded=()=>['memos','links','blobs','books'].forEach(s=>r.result.objectStoreNames.contains(s)||r.result.createObjectStore(s,{keyPath:'id'}));r.onblocked=()=>toast('ほかのタブで開いている「あたまのメモ」を閉じてください');r.onsuccess=()=>{r.result.onversionchange=()=>r.result.close();ok(r.result)};r.onerror=()=>ng(r.error)});
const all=s=>new Promise((ok,ng)=>{const r=db.transaction(s).objectStore(s).getAll();r.onsuccess=()=>ok(r.result);r.onerror=()=>ng(r.error)});
const get=(s,id)=>new Promise((ok,ng)=>{const r=db.transaction(s).objectStore(s).get(id);r.onsuccess=()=>ok(r.result);r.onerror=()=>ng(r.error)});
const write=(s,puts,dels=[])=>new Promise((ok,ng)=>{const t=db.transaction(s,'readwrite'),o=t.objectStore(s);puts.forEach(x=>o.put(x));dels.forEach(x=>o.delete(x));t.oncomplete=()=>ok();t.onerror=t.onabort=()=>ng(t.error)});
const put=(s,x)=>write(s,[x]).catch(e=>{toast('保存できませんでした。空き容量を確認してください');throw e});
const by=id=>memos.find(m=>m.id===id);
function refresh(){memos.sort((a,b)=>b.created-a.created);net=deepen(connect(memos),memos,new Set(links.filter(l=>l.state==='no').map(l=>l.id)))}
const bookOf=m=>m.book&&books.find(b=>b.id===m.book),STATE={read:'読んだ',now:'読んでる',want:'読みたい'},inBook=id=>memos.filter(m=>m.book===id);
const cite=m=>{const b=bookOf(m);return b?`『${b.title}』${m.page?' p.'+m.page:''}${m.quote?'の言葉':''}`:''};
const tenseOf=m=>m.tense||net.R.get(m.id)?.tense||'now';
const linkOf=(a,b)=>links.find(l=>l.id===pairKey(a,b));
// Claudeの答えから読みこんだつながりを先に、そのあとに端末内で見つけたものを並べる
const aiPairs=()=>pref.get('aipairs',[]).filter(p=>by(p.a)&&by(p.b)).map(p=>({...p,key:pairKey(p.a,p.b),shared:[],themes:[],ai:true}));
const suggestions=()=>{const ai=aiPairs(),k=new Set(ai.map(p=>p.key));return[...ai,...net.pairs.filter(p=>!k.has(p.key))].filter(p=>!linkOf(p.a,p.b))};
const markOf=(p,id)=>{const t=p.deep&&(id===p.a?p.x:p.y);return t?rx(t):p.shared[0]||p.themes[0]?topicRe(p.shared[0]||'#'+p.themes[0]):null};

/* ---- 表示の道具 ---- */
const D=(t,o)=>new Intl.DateTimeFormat('ja-JP',o).format(t);
const day=t=>D(t,{year:'numeric',month:'long',day:'numeric',weekday:'short'}),clock=t=>D(t,{hour:'2-digit',minute:'2-digit'}),stamp=t=>D(t,{year:'numeric',month:'numeric',day:'numeric'})+' '+clock(t);
const toastEl=$('toast');let tt;function toast(msg,label,fn){const e=toastEl,host=$('dlg').open?$('dlg'):document.body;host.append(e);e.textContent=msg;if(label){const b=document.createElement('button');b.textContent=label;b.onclick=()=>{e.hidden=true;fn()};e.append(b)}e.hidden=false;clearTimeout(tt);tt=setTimeout(()=>e.hidden=true,label?8000:3500)}
const hl=(t,re)=>{if(!re)return esc(t);const m=t.match(re);return m&&m[0]?esc(t.slice(0,m.index))+'<mark>'+esc(m[0])+'</mark>'+esc(t.slice(m.index+m[0].length)):esc(t)};
const memoBtn=(m,re,date,give)=>{const n=links.filter(l=>l.state==='ok'&&(l.a===m.id||l.b===m.id)).length;
  return`<button class="memo" ${give?`aria-pressed="${picked.has(m.id)}" data-give`:'data-open'}="${esc(m.id)}"><span class="meta"><span>${date?stamp(m.created):clock(m.created)}</span><span>${TENSE[tenseOf(m)]}</span>${bookOf(m)?`<span>${esc(cite(m))}</span>`:''}${m.src.map(s=>`<span>${esc(s)}</span>`).join('')}${m.notes.length?`<b>メモ ${m.notes.length}</b>`:''}${n?`<b>つながり ${n}</b>`:''}${m.sample?'<span>見本</span>':''}</span><span class="body">${m.text?hl(m.text,re):'（文字なし）'}</span>${m.photos.map(p=>`<img class="thumb" alt="写真" data-blob="${esc(p)}">`).join('')}</button>`};
async function paint(root){for(const e of root.querySelectorAll('[data-blob]')){const b=await get('blobs',e.dataset.blob).catch(()=>0);if(!b||!e.isConnected)continue;const u=URL.createObjectURL(b.blob);urls.push(u);e.src=u}}
const head=(t,s='')=>`<h2>${t}</h2>${s&&`<p class="sub">${s}</p>`}`;

/* ---- 画面 ---- */
function show(t){if(giving){giving=false;picked.clear()}tab=t;pref.set('tab',t);document.querySelectorAll('nav button').forEach(b=>b.dataset.tab===t?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));$('pad').hidden=t!=='write';$('page').className=t==='write'?'split':'wide';draw()}
function draw(){if(!$('dlg').open){urls.forEach(URL.revokeObjectURL);urls=[]}const m=$('main');
  if(tab==='write')drawList(m);else if(tab==='link')drawLinks(m);else if(tab==='book')drawBooks(m);else if(tab==='think')drawTrain(m);else drawTrace(m);paint(m)}
const emptyHtml=`<div class="empty"><h2>まだメモがありません</h2><p class="sub">見本で、つながりやふりかえりの動きを試せます。あとでまとめて消せます。</p><button data-act="sample">見本を入れてみる</button></div>`;
function listHtml(){const q=query.trim().toLowerCase(),re=q?rx(q):null,r=memos.filter(m=>(filter==='all'||tenseOf(m)===filter)&&(!q||[m.text,...m.notes.map(n=>n.text)].join('\n').toLowerCase().includes(q)));
  let d='',h='';for(const m of r.slice(0,limit)){const x=day(m.created);if(x!==d)h+=`<p class="day">${d=x}</p>`;h+=memoBtn(m,re,0,giving)}
  return(h||'<p class="empty sub">あてはまるメモはありません</p>')+(r.length>limit?'<button data-act="more">もっと見る</button>':'')}
/* ---- 今日の1枚 ---- */
const today=()=>new Date().toLocaleDateString('sv');
// 1日1枚。最近出したものは避け、節目の日や、最近また考えている話題のメモを選びやすくする
function pickToday(skip=[]){const now=Date.now(),seen=pref.get('seen',{}),fresh=new Set(memos.filter(m=>now-m.created<7*DAY).flatMap(m=>[...net.R.get(m.id).w.keys(),...net.R.get(m.id).th])),c=memos.filter(m=>m.text&&now-m.created>=7*DAY&&!skip.includes(m.id));
  const sc=m=>{const d=(now-m.created)/DAY,R=net.R.get(m.id),ago=seen[m.id]?(now-seen[m.id])/DAY:999;return Math.random()+(ago<30?-6+ago/10:0)+([7,30,90,180,365,730].some(x=>Math.abs(d-x)<Math.max(1,x*.03))?1:0)+Math.min(1,[...R.w.keys(),...R.th].filter(k=>fresh.has(k)).length*.4)+(R.mood?.3:0)};
  return c.map(m=>[sc(m),m]).sort((a,b)=>b[0]-a[0])[0]?.[1]}
function setToday(m,skip=[]){const t={d:today(),id:m.id,skip};pref.set('today',t);const s=pref.get('seen',{});s[m.id]=Date.now();for(const k in s)if(!by(k))delete s[k];pref.set('seen',s);return t}
function getToday(){let t=pref.get('today',null);if(t?.d===today()&&(t.off||by(t.id)))return t;const m=pickToday();return m?setToday(m):null}
function todayHtml(){const t=getToday();if(!t)return'<p class="sub">書いて1週間たったメモが、「今日の1枚」としてここに出てきます。</p>';if(t.off)return'';
  const m=by(t.id),a=t.reply&&by(t.reply);return`<section id="today"><h2>今日の1枚</h2><button class="memo" data-open="${esc(m.id)}"><span class="meta"><span>${span(Date.now()-m.created)}前</span>${bookOf(m)?`<span>${esc(cite(m))}</span>`:''}${m.sample?'<span>見本</span>':''}</span><span class="body">${esc(m.text)}</span></button>${a?`<button class="memo" data-open="${esc(a.id)}"><span class="meta"><b>いまの自分</b></span><span class="body">${esc(a.text)||'（写真・音声）'}</span></button>`:`<p><strong>${m.quote?'今読むと、どう思う？':'今はどう思う？'}</strong></p><div class="row"><button class="main" data-reply="${esc(m.id)}">書いてみる</button><button data-act="other">ほかの1枚</button><button class="text" data-act="off">今日はいい</button></div>`}</section>`}
function other(){const t=getToday();if(!t)return;let skip=[...(t.skip||[]),t.id],m=pickToday(skip);if(!m){skip=[t.id];m=pickToday(skip)}if(!m){toast('ほかに1週間より前のメモがありません');return}setToday(m,skip);draw()}
let limit=80;
function drawList(m){if(!memos.length){m.innerHTML=emptyHtml;return}
  const last=pref.get('backup',0),un=memos.filter(x=>!x.sample&&x.updated>last).length;
  m.innerHTML=`<div class="tools"><input id="q" type="search" placeholder="メモをさがす" aria-label="メモをさがす" value="${esc(query)}"><div class="seg">${Object.entries({all:'すべて',...TENSE}).map(([k,v])=>`<button data-filter="${k}" aria-pressed="${filter===k}">${v}</button>`).join('')}</div></div>${un>=20?`<p class="sub">${un}件がまだバックアップされていません。<button class="text" data-act="backup">書き出す</button></p>`:''}${giving?'':'<p><button data-act="givemode">選んでClaudeに渡す</button></p>'}<div id="list">${listHtml()}</div>${giving?`<div id="givebar" class="row">${giveBar()}</div>`:''}`;if(filter==='all'&&!query&&!giving)m.insertAdjacentHTML('afterbegin',todayHtml());
  $('q').oninput=e=>{query=e.target.value;limit=80;if($('today'))$('today').hidden=!!query;$('list').innerHTML=listHtml();paint($('list'))}}
function pairHtml(p,ok){const[a,b]=[by(p.a),by(p.b)].sort((x,y)=>x.created-y.created),c=m=>{const re=ok?null:markOf(p,m.id);return`<button data-open="${esc(m.id)}"><span class="sub">${stamp(m.created)} ${esc(cite(m))}</span><span>${hl(p.deep&&m.text.length<=140?m.text:snip(m.text,re,90)||'（写真・音声）',re)}</span></button>`};
  return`<div class="pair"><p class="why">${ok?esc(p.note||p.why||p.kind):esc(p.why)}</p>${p.ask?`<p>${esc(p.ask)}</p>`:''}<div class="two">${c(a)}${c(b)}</div><div class="row">${ok?`<span class="sub">${esc(p.kind)}</span><button class="text" data-link="${esc(p.id)}">言葉を直す</button><button class="text" data-unlink="${esc(p.id)}">はずす</button>`:`<span class="sub">${esc(p.kind)}${p.ai?'（Claudeの答えから）':''}</span><button class="main" data-yes="${esc(p.key)}">つなげる</button><button data-no="${esc(p.key)}">ちがう</button>`}</div></div>`}
function drawLinks(m){if(memos.length<2){m.innerHTML=memos.length?head('つながり','メモが2件以上になると、つながりをさがします。'):emptyHtml;return}
  const s=suggestions(),ok=links.filter(l=>l.state==='ok'&&by(l.a)&&by(l.b)).sort((a,b)=>b.created-a.created);
  const hide=new Set(pref.get('noflow',[])),fl=net.flows.filter(f=>!hide.has(f.key)&&f.ids.every(by));
  m.innerHTML=`<section>${head('考えの流れ',fl.length?'別々のメモを、ひとつの話として読んでみたものです。推測なので、ちがうと思ったら消してください。':'')}${fl.map(flowHtml).join('')||'<p class="empty sub">近いことを書いたメモが3件以上になると、ひとつの流れとしてここに出ます。</p>'}</section><section>${head('つながりの地図','赤い線は自分でつなげたもの、点線はつながっていそうなもの。')}<svg id="map" role="group" aria-label="つながりの地図"></svg></section>
  <section>${head('つながっていそうなメモ',s.length?'言葉の意味の近さと、悩み・気づき・うまくいったことの組み合わせからの推測です。':'')}${s.slice(0,12).map(p=>pairHtml(p)).join('')||'<p class="empty sub">いまは見つかっていません。メモが増えるとまたさがします。</p>'}</section>
  <section>${head('つなげたメモ')}${ok.map(l=>pairHtml(l,1)).join('')||'<p class="empty sub">まだありません。</p>'}</section>
  <section>${head('Claudeにもっと深く読んでもらう','渡すメモは、コピーする前に確認して消したり直したりできます。答えを下に貼ると、つながりとしてここに戻せます。')}<div class="row" style="margin:10px 0"><button data-act="ai">最近の30件を渡す</button><button data-act="givelist">メモを選んで渡す</button></div><label for="ans">Claudeの答え</label><textarea id="ans" rows="4" placeholder="答えを全部コピーして、ここに貼る"></textarea><p style="margin-top:8px"><button class="main" data-act="answer">つながりを読みこむ</button></p></section>`;
  drawMap(s,ok)}
function flowHtml(f){return`<div class="flow"><h3>${esc(f.name)}</h3><p class="why">${esc(f.tx+f.end)}</p><ol>${f.steps.map(s=>`<li><button data-open="${esc(s.id)}"><span class="sub">${D(s.created,{year:'numeric',month:'numeric',day:'numeric'})}　${RN[s.role]}</span><br>${esc(cut(s.t,60))}</button></li>`).join('')}</ol><p><strong>${esc(f.ask)}</strong></p><div class="row"><button class="main" data-flow="${esc(f.key)}">この問いに答える</button><button data-flowai="${esc(f.key)}">Claudeに渡す</button><button class="text" data-noflow="${esc(f.key)}">ちがう</button></div></div>`}
function drawMap(s,ok){const v=$('map'),W=v.clientWidth,H=420,E=[...ok.map(l=>({a:l.a,b:l.b,ok:1})),...s.slice(0,40).map(p=>({a:p.a,b:p.b}))],max=W<600?14:32,ids=[...new Set(E.flatMap(e=>[e.a,e.b]))].slice(0,max);
  const N=ids.map((id,i)=>({id,x:W/2+Math.cos(i*2.4)*(20+i*W/80),y:H/2+Math.sin(i*2.4)*(20+i*5)})),I=new Map(N.map(n=>[n.id,n])),L=E.filter(e=>I.has(e.a)&&I.has(e.b));
  if(!N.length){v.innerHTML=`<text x="${W/2}" y="${H/2}">つながりが見つかると、ここに出ます</text>`;return}
  for(let k=0;k<300;k++){const c=1-k/300;for(const a of N){a.fx=(W/2-a.x)*.02;a.fy=(H/2-a.y)*.03;for(const b of N)if(a!==b){let dx=a.x-b.x||.1,dy=(a.y-b.y)*1.7||.1,d=dx*dx+dy*dy;const f=W*H/N.length*.13/Math.max(d,60);a.fx+=dx*f*.12;a.fy+=dy*f*.12}}
    for(const e of L){const a=I.get(e.a),b=I.get(e.b),dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)||1,f=(d-110)*.04;a.fx+=dx/d*f;a.fy+=dy/d*f;b.fx-=dx/d*f;b.fy-=dy/d*f}
    for(const a of N){a.x=Math.min(W-68,Math.max(68,a.x+Math.max(-20,Math.min(20,a.fx))*c));a.y=Math.min(H-40,Math.max(24,a.y+Math.max(-20,Math.min(20,a.fy))*c))}}
  v.innerHTML=L.map(e=>{const a=I.get(e.a),b=I.get(e.b);return`<line class="${e.ok?'ok':'maybe'}" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/>`}).join('')+N.map(n=>{const t=by(n.id).text.replace(/\s+/g,' ')||'写真・音声';return`<g role="button" tabindex="0" data-open="${esc(n.id)}" aria-label="${esc(t.slice(0,40))}"><rect x="${n.x-45}" y="${n.y-14}" width="90" height="46" fill="transparent"/><circle cx="${n.x}" cy="${n.y}" r="9"/><text x="${n.x}" y="${n.y+26}">${esc(t.slice(0,8))}${t.length>8?'…':''}</text></g>`}).join('')}
function drawTrace(m){if(!memos.length){m.innerHTML=emptyHtml;return}
  const now=Date.now(),back=[[365,'1年前'],[90,'3か月前'],[30,'1か月前'],[7,'1週間前']].map(([d,l])=>{const t=now-d*DAY,w=d*.15*DAY,c=memos.filter(x=>Math.abs(x.created-t)<w).sort((a,b)=>Math.abs(a.created-t)-Math.abs(b.created-t))[0];return c&&[l,c]}).filter(Boolean);
  if(!topic&&net.topics[0])topic=net.topics[0].k;
  m.innerHTML=`<section>${head('考えの移り変わり','言葉を選ぶと、古い順に並びます。')}<div class="tools" style="margin-top:10px"><input id="tq" type="search" placeholder="ほかの言葉でたどる" aria-label="ほかの言葉でたどる"></div><div class="seg">${net.topics.map(t=>`<button data-topic="${esc(t.k)}" aria-pressed="${t.k===topic}">${esc(t.k.replace('#',''))} ${t.ids.length}</button>`).join('')}</div><div id="trail"></div></section>
  <section>${head('あのころの自分')}${back.map(([l,x])=>`<p class="day">${l}ごろ</p>${memoBtn(x,null,1)}`).join('')||'<p class="empty sub">1週間たつと、ここに前のメモが出てきます。</p>'}</section>`;
  $('tq').onchange=e=>{if(e.target.value.trim()){topic=e.target.value.trim();document.querySelectorAll('[data-topic]').forEach(b=>b.setAttribute('aria-pressed',false));drawTrail()}};drawTrail()}
function trailOf(k){const t=net.topics.find(x=>x.k===k),re=topicRe(k);return(t?t.ids.map(by):memos.filter(m=>re.test(m.text)||m.notes.some(n=>re.test(n.text)))).sort((a,b)=>a.created-b.created)}
function drawTrail(){const e=$('trail');if(!topic){e.innerHTML='<p class="empty sub">同じ話題のメモが2件以上になると、ここに言葉が並びます。</p>';return}
  const r=trailOf(topic),re=topicRe(topic),n={past:0,now:0,future:0};r.forEach(m=>n[tenseOf(m)]++);if(!r.length){e.innerHTML='<p class="empty sub">その言葉のメモはありません。</p>';return}
  const M={'-1':'しんどめ','0':'','1':'前向き'};let h='';r.forEach((m,i)=>{if(i){const g=m.created-r[i-1].created,a=net.R.get(r[i-1].id).mood,b=net.R.get(m.id).mood;h+=`<p class="gap">${g<DAY?'同じころ':span(g)+'後'}${a!==b&&a&&b?`　${M[a]} → ${M[b]}`:''}</p>`}
    h+=memoBtn(m,re,1)+m.notes.map(x=>`<div class="note"><p class="q">${stamp(x.created)}${x.quote?`　「${esc(x.quote)}」に`:''}</p><p>${esc(x.text)}</p></div>`).join('')});
  e.innerHTML=`<p style="margin-top:18px"><strong>「${esc(topic.replace('#',''))}」は${r.length}件。</strong>${Object.keys(n).filter(k=>n[k]).map(k=>`${TENSE[k]} ${n[k]}`).join('、')}</p><div class="trail">${h}</div><div class="row" style="margin-top:14px"><button class="main" data-reply="${esc(r.at(-1).id)}">いま思うことを書く</button><button data-act="aitopic">この流れをClaudeに渡す</button></div>`;paint(e)}

/* ---- 1件のメモ ---- */
function bodyHtml(m){const A=m.notes.filter(n=>n.quote&&n.start>=0),c=[...new Set([0,m.text.length,...A.flatMap(n=>[n.start,n.start+n.quote.length])])].sort((a,b)=>a-b);let h='';
  for(let i=0;i<c.length-1;i++){const s=esc(m.text.slice(c[i],c[i+1])),on=A.filter(n=>n.start<=c[i]&&n.start+n.quote.length>=c[i+1]),end=on.filter(n=>n.start+n.quote.length===c[i+1]).map(n=>m.notes.indexOf(n)+1);h+=on.length?`<mark data-n="${esc(on.at(-1).id)}"${end.length?` data-c="${end.join(',')}"`:''}>${s}</mark>`:s}return h}
function openMemo(id){const m=by(id);if(!m)return;cur=id;sel=null;
  const mine=links.filter(l=>l.state==='ok'&&(l.a===id||l.b===id)&&by(l.a)&&by(l.b)),sug=suggestions().filter(p=>p.a===id||p.b===id).slice(0,4),oth=p=>by(p.a===id?p.b:p.a);
  const li=(p,ok)=>{const o=oth(p),re=ok?null:markOf(p,o.id);return`<div class="pair" style="padding:12px 0"><p><strong>${esc(ok?p.note||p.why||p.kind:p.why)}</strong></p>${p.ask?`<p class="sub">${esc(p.ask)}</p>`:''}<button class="memo" style="border:0;padding:0" data-open="${esc(o.id)}"><span class="sub">${stamp(o.created)}</span><br>${hl(snip(o.text,re,80)||'（写真・音声）',re)}</button><div class="row">${ok?`<span class="sub">${esc(p.kind)}</span><button class="text" data-link="${esc(p.id)}">言葉を直す</button><button class="text" data-unlink="${esc(p.id)}">はずす</button>`:`<button data-yes="${esc(p.key)}">つなげる</button><button class="text" data-no="${esc(p.key)}">ちがう</button>`}</div></div>`};
  const d=$('dlg');d.innerHTML=`<div class="top"><span class="grow sub">${day(m.created)} ${clock(m.created)}</span><button data-act="edit">直す</button><button data-act="del">消す</button><button data-act="close" class="main">閉じる</button></div><div class="in">
  <div><div id="full">${bodyHtml(m)}</div>${m.photos.map(p=>`<img class="photo" alt="元の写真" data-blob="${esc(p)}">`).join('')}${m.audio.map(p=>`<audio controls data-blob="${esc(p)}"></audio>`).join('')}
  ${bookOf(m)?`<p><button class="text" data-book="${esc(m.book)}">${esc(cite(m))}</button></p>`:''}<div class="seg" role="group" aria-label="いつのことか">${Object.entries(TENSE).map(([k,v])=>`<button data-tense="${k}" aria-pressed="${tenseOf(m)===k}">${v}</button>`).join('')}</div><p><button data-act="giveone">Claudeに渡す</button></p></div>
  <div><h3>つけ足したメモ</h3>${m.notes.map((n,i)=>`<div class="note" id="n-${esc(n.id)}"><p class="q">${i+1}　${stamp(n.created)}${n.quote?`　「${esc(n.quote)}」に${n.start<0?'（本文からなくなった言葉）':''}`:''}</p><p>${esc(n.text)}</p><button class="text" data-delnote="${esc(n.id)}">消す</button></div>`).join('')||'<p class="sub">本文の言葉をなぞって選ぶと、その言葉にメモをつけられます。</p>'}
  <label for="note" id="notefor" class="sub">全体にメモをつける</label><textarea id="note" rows="2"></textarea><div class="row"><button data-act="note">つけ足す</button><button class="text" data-act="unsel" id="unsel" hidden>全体につけるに戻す</button></div></div>
  <div><h3>つながり</h3>${mine.map(l=>li(l,1)).join('')}${sug.length?'<p class="sub">つながっていそう</p>'+sug.map(p=>li(p)).join(''):''}<div class="row"><button data-act="pick">自分でつなぐ</button><button data-reply="${esc(id)}">いま思うことを書く</button></div><div id="picker"></div></div>
  ${m.history.length?`<details><summary>直す前の文（${m.history.length}）</summary>${m.history.map(h=>`<div class="note"><p class="q">${stamp(h.at)}まで</p><p>${esc(h.text)}</p></div>`).join('')}</details>`:''}
  </div><button id="selbar" class="main" hidden></button>`;
  if(!d.open)d.showModal();d.scrollTop=0;paint(d)}
function editMemo(){const m=by(cur),l=new Date(m.created-new Date(m.created).getTimezoneOffset()*6e4).toISOString().slice(0,16);
  $('dlg').innerHTML=`<div class="top"><span class="grow"><strong>メモを直す</strong></span><button data-open="${esc(m.id)}">やめる</button><button class="main" data-act="saveedit">保存</button></div><div class="in"><div><label for="et">本文</label><textarea id="et" rows="12">${esc(m.text)}</textarea><label for="ed">日時</label><input id="ed" type="datetime-local" value="${l}"><label for="eb">本</label><select id="eb">${bookOpts(m.book)}</select><label for="ep">ページ</label><input id="ep" inputmode="numeric" value="${esc(m.page||'')}"><label class="check"><input type="checkbox" id="eq"${m.quote?' checked':''}>本に書いてあった言葉</label><p class="sub">昔のノートを写したときは、書いた日に変えられます。直す前の文も残ります。</p></div>${m.photos.map(p=>`<img class="photo" alt="元の写真" data-blob="${esc(p)}">`).join('')}</div>`;paint($('dlg'))}
async function setText(m,t){if(t===m.text)return;reanchor(m.notes,m.text,t);if(m.text)m.history.unshift({text:m.text,at:Date.now()});m.text=t}
function linkForm(a,b,p){const id=pairKey(a,b),l=linkOf(a,b)||{id,a,b,kind:p?.kind||'似てる',why:p?.why||'',ask:p?.ask||'',note:'',created:Date.now()},was=cur;cur=null;const x=by(a),y=by(b),d=$('dlg');
  d.innerHTML=`<div class="top"><strong class="grow">どうつながってる？</strong><button data-act="${was?'back':'close'}">やめる</button><button class="main" id="oklink">つなげる</button></div><div class="in"><div class="two">${[x,y].map(m=>`<div><p class="sub">${stamp(m.created)}</p><p>${esc(m.text.slice(0,200))}</p></div>`).join('')}</div><div><label for="lk">つながりかた</label><select id="lk">${KINDS.map(k=>`<option${k===l.kind||!KINDS.includes(l.kind)&&k==='そのほか'?' selected':''}>${k}</option>`).join('')}</select><label for="ln">つまり、こういうこと${l.ask?`<br><span class="sub">${esc(l.ask)}</span>`:''}</label><textarea id="ln" rows="3" placeholder="${esc(l.why||'自分の言葉で')}">${esc(l.note||'')}</textarea><p class="sub">空のままでもつなげられます。</p></div></div>`;
  d.dataset.back=was||'';if(!d.open)d.showModal();
  $('oklink').onclick=async()=>{Object.assign(l,{state:'ok',kind:$('lk').value,note:$('ln').value.trim()});links=links.filter(z=>z.id!==id);links.push(l);await put('links',l);was?openMemo(was):closeDlg();draw();toast('つなげました')}}
function closeDlg(){const d=$('dlg');document.body.append(toastEl);d.close()}
$('dlg').addEventListener('close',()=>{cur=null;sel=null;document.body.append(toastEl);draw()});
function picker(){const e=$('picker');e.innerHTML='<input id="pq" type="search" aria-label="つなぐメモをさがす" placeholder="つなぐメモをさがす"><div id="pl"></div>';const f=()=>{const q=$('pq').value.toLowerCase();$('pl').innerHTML=memos.filter(m=>m.id!==cur&&m.text.toLowerCase().includes(q)).slice(0,12).map(m=>`<button class="memo" data-pick="${esc(m.id)}"><span class="sub">${stamp(m.created)}</span><br>${esc(m.text.slice(0,60))}</button>`).join('')||'<p class="sub">ありません</p>'};$('pq').oninput=f;f();$('pq').focus()}

document.addEventListener('selectionchange',()=>{const f=$('full'),b=$('selbar');if(!f||!b)return;const s=getSelection();
  if(!s.rangeCount||s.isCollapsed||!f.contains(s.anchorNode)||!f.contains(s.focusNode)){b.hidden=true;return}
  const r=s.getRangeAt(0),p=document.createRange();p.selectNodeContents(f);p.setEnd(r.startContainer,r.startOffset);let q=r.toString(),st=p.toString().length;const lead=q.length-q.trimStart().length;q=q.trim();if(!q){b.hidden=true;return}
  b.pend={quote:q,start:st+lead};b.textContent=`「${q.length>12?q.slice(0,12)+'…':q}」にメモ`;b.hidden=false});
function useSel(){sel=$('selbar').pend;$('selbar').hidden=true;$('notefor').textContent=`「${sel.quote}」にメモをつける`;$('unsel').hidden=false;$('note').focus();$('note').scrollIntoView({block:'center'})}

/* ---- 書く ---- */
/* ---- 本 ---- */
const newBook=(title,author,state)=>({id:uid(),title,author,state,sum:'',created:Date.now(),done:state==='read'?Date.now():null,updated:Date.now()});
const bookOpts=v=>`<option value="">本ではない</option>${[...books].sort((a,b)=>b.updated-a.updated).map(b=>`<option value="${esc(b.id)}"${b.id===v?' selected':''}>${esc(b.title)}</option>`).join('')}`;
let pickOpen=false;const PH='思いついたまま、どうぞ',ASK=['いちばん残った言葉は？','読む前の自分と、どこが変わった？','明日からやってみることは？'];
function drawPick(v){v??=$('bk').value;$('bk').innerHTML=bookOpts(v).replace('<option value="">本ではない</option>','')+`<option value="new"${v==='new'||!books.length?' selected':''}>＋ 新しい本</option>`;$('bt').hidden=$('bk').value!=='new';$('bookrow').hidden=!pickOpen;$('frombook').setAttribute('aria-pressed',pickOpen);if($('bt').hidden)$('bt').value=''}
$('bk').onchange=()=>{drawPick();if(!$('bt').hidden)$('bt').focus()};$('frombook').onclick=()=>{pickOpen=!pickOpen;drawPick()};
function writeIn(id,q){closeDlg();show('write');pickOpen=true;drawPick(id);draft.placeholder=q||PH;draft.focus()}
function drawBooks(m){m.innerHTML=`<section>${head('本','読んだ本も、自分のメモとつながります。')}<form id="find" class="tools" style="margin-top:12px"><input id="fq" aria-label="本のURL、ISBN、名前" placeholder="本のURLを貼る（ISBNや名前でも）"><button id="fb" class="main">さがす</button></form><p class="sub">さがすときだけネットを使い、本の番号か名前を openBD と Google ブックスに送ります。メモは送りません。</p><div id="found" role="status"></div><form id="addbook" class="tools" style="margin-top:16px"><input id="nt" aria-label="本の名前" placeholder="本の名前"><input id="na" aria-label="書いた人" placeholder="書いた人（なくてもOK）"><select id="ns" aria-label="読書の状態" style="width:auto">${Object.entries(STATE).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select><button class="main">足す</button></form></section>
  ${['now','read','want'].map(k=>{const l=books.filter(b=>b.state===k).sort((a,b)=>(b.done||b.updated)-(a.done||a.updated));return l.length?`<section>${head(STATE[k]+' '+l.length)}${l.map(b=>`<button class="memo" data-book="${esc(b.id)}"><span class="meta"><span>${esc(b.author)}</span>${b.done&&k==='read'?`<span>${day(b.done)}に読了</span>`:''}${inBook(b.id).length?`<b>メモ ${inBook(b.id).length}</b>`:''}${b.sample?'<span>見本</span>':''}</span><strong>${esc(b.title)}</strong>${b.sum?`<br>${esc(b.sum)}`:''}</button>`).join('')}</section>`:''}).join('')||'<p class="empty sub">まだ本がありません。いま読んでいる本からどうぞ。</p>'}`;
  $('find').onsubmit=e=>{e.preventDefault();findBook($('fq').value)};$('nt').oninput=e=>{if(!e.target.value)pend=null};
  $('addbook').onsubmit=async e=>{e.preventDefault();const t=$('nt').value.trim();if(!t){$('nt').focus();return}const b={...newBook(t,$('na').value.trim(),$('ns').value),...pend};pend=null;await put('books',b);books.push(b);drawPick();draw();toast('本を足しました')}}
let pend=null,findNo=0;
const lineOf=b=>[b.author,b.publisher,b.pub].filter(Boolean).join('　');
function fill(b){pend={isbn:b.isbn||'',publisher:b.publisher||'',pub:b.pub||'',desc:b.desc||'',url:b.url||''};$('nt').value=b.title||'';$('na').value=b.author||''}
async function findBook(v){const p=parseBook(v),e=$('found'),no=++findNo;pend=null;if(!v.trim()){$('fq').focus();return}
  const had=p.isbn&&books.find(b=>b.isbn===p.isbn);if(had){e.innerHTML=`<p>この本はもう入っています。</p><button class="memo" data-book="${esc(had.id)}"><strong>${esc(had.title)}</strong></button>`;return}
  const hand=(msg)=>{fill({title:p.q,isbn:p.isbn,url:p.url});e.textContent=msg};
  if(!p.isbn&&!p.q)return hand(p.short?'短いURLからは本を特定できません。本の名前を入れてさがすか、ブラウザで開いたあとの長いURLを貼ってください。':'このURLには本の番号がありませんでした。ページにあるISBN（978から始まる番号）か、本の名前を貼ってください。');
  if(!navigator.onLine)return hand('オフラインなので情報を取れません。下に名前を入れれば、このまま足せます。');
  $('fb').disabled=true;e.textContent='さがしています…';const{list,failed}=await lookupBook(p);if(no!==findNo||!$('found')?.isSameNode(e))return;$('fb').disabled=false;
  if(!list.length)return hand(failed?'いま情報を取れませんでした。少し待ってもう一度さがすか、下に名前を入れて足してください。':'見つかりませんでした。別の言葉でさがすか、下に名前を入れて足してください。');
  if(p.isbn&&list.length===1){fill(list[0]);e.innerHTML=`<p><strong>${esc(list[0].title)}</strong><br><span class="sub">${esc(lineOf(list[0]))}</span></p><p>見つかりました。状態を選んで「足す」を押してください。</p>`;return}
  e.innerHTML='<p>どの本ですか？</p>'+list.map((b,i)=>`<button class="memo" data-i="${i}"><strong>${esc(b.title)}</strong><br><span class="sub">${esc(lineOf(b))}</span></button>`).join('');
  e.querySelectorAll('[data-i]').forEach(x=>x.onclick=()=>{fill(list[x.dataset.i]);e.innerHTML='<p>下に入れました。状態を選んで「足す」を押してください。</p>'})}
function openBook(id){const b=books.find(x=>x.id===id);if(!b)return;cur=null;sel=null;const ms=inBook(id).sort((x,y)=>(parseInt(x.page)||1e9)-(parseInt(y.page)||1e9)||x.created-y.created),own=p=>(by(p.a)?.book===id)!==(by(p.b)?.book===id)&&by(p.a)&&by(p.b),ok=links.filter(l=>l.state==='ok'&&own(l)),sug=suggestions().filter(own).slice(0,6),d=$('dlg');
  d.innerHTML=`<div class="top"><strong class="grow">本</strong><button data-delbook="${esc(id)}">消す</button><button class="main" data-act="close">閉じる</button></div><div class="in">
  <div><label for="b-t">本の名前</label><input id="b-t" value="${esc(b.title)}"><label for="b-a">書いた人</label><input id="b-a" value="${esc(b.author)}"><div class="seg" role="group" aria-label="読書の状態">${Object.entries(STATE).map(([k,v])=>`<button data-state="${k}" aria-pressed="${b.state===k}">${v}</button>`).join('')}</div>${b.publisher||b.pub||b.url||b.isbn?`<p class="sub">${esc([b.publisher,b.pub,b.isbn&&'ISBN '+b.isbn].filter(Boolean).join('　'))}${/^https?:\/\//.test(b.url)?` <a href="${esc(b.url)}" target="_blank" rel="noopener noreferrer">本のページを開く</a>`:''}</p>`:''}${b.desc?`<details><summary>内容紹介</summary><p style="white-space:pre-wrap">${esc(b.desc)}</p></details>`:''}<label for="b-s">ひとことで言うと</label><textarea id="b-s" rows="2">${esc(b.sum)}</textarea></div>
  <div><h3>この本のメモ</h3>${ms.map(m=>memoBtn(m,null,1)).join('')||'<p class="sub">まだありません。ページの写真から文字を取りこむこともできます。</p>'}<p><button class="main" data-writein="${esc(id)}">この本のメモを書く</button></p></div>
  <div><h3>読んで考える</h3><div class="row">${ASK.map(q=>`<button data-writein="${esc(id)}" data-q="${q}">${q}</button>`).join('')}</div></div>
  <div><h3>自分の考えとのつながり</h3>${ok.map(l=>pairHtml(l,1)).join('')+sug.map(p=>pairHtml(p)).join('')||'<p class="sub">この本のメモが増えると、ほかのメモとのつながりが出ます。</p>'}</div></div>`;
  const keepB=async()=>{b.title=$('b-t').value.trim()||b.title;b.author=$('b-a').value.trim();b.sum=$('b-s').value.trim();b.updated=Date.now();await put('books',b);drawPick()};for(const i of['b-t','b-a','b-s'])$(i).onchange=keepB;
  d.querySelectorAll('[data-state]').forEach(x=>x.onclick=async()=>{b.state=x.dataset.state;b.done=b.state==='read'?b.done||Date.now():null;await keepB();d.querySelectorAll('[data-state]').forEach(y=>y.setAttribute('aria-pressed',y===x))});
  if(!d.open)d.showModal();d.scrollTop=0;paint(d)}
async function delBook(id){const b=books.find(x=>x.id===id);books=books.filter(x=>x!==b);await write('books',[],[id]);closeDlg();drawPick();draw();toast('本を消しました。メモは残っています','元に戻す',async()=>{books.push(b);await put('books',b);drawPick();draw()})}

const draft=$('draft');let replyTo=null,replyMore=[];
function keep(){pref.set('draft',draft.value);$('save').disabled=!(draft.value.trim()||shots.length||audios.length)}
draft.oninput=()=>{keep()};
async function save(){if($('save').disabled)return;await stopVoice();if(pickOpen&&$('bk').value==='new'&&!$('bt').value.trim()){toast('本の名前を入れてください');$('bt').focus();return}const text=draft.value.trim();if(!text&&!shots.length&&!audios.length)return;
  const now=Date.now();let nb=null,bid=pickOpen?$('bk').value:'';if(bid==='new'){const t=$('bt').value.trim();nb=books.find(b=>b.title===t);if(!nb)nb=newBook(t,'','now');bid=nb.id}
  const m={book:bid||null,page:bid?$('bp').value.trim():'',quote:!!bid&&$('bq').checked,id:uid(),text,created:now,updated:now,tense:null,photos:shots.map(s=>s.id),audio:audios.map(a=>a.id),notes:[],history:[],src:[usedVoice||audios.length?'声':'',shots.length?'写真':''].filter(Boolean)};
  const bl=[...shots,...audios].map(s=>({id:s.id,blob:s.blob}));$('save').disabled=true;
  try{if(bl.length)await write('blobs',bl);if(nb)await write('books',[nb]);await write('memos',[m])}catch(e){$('save').disabled=false;toast('保存できませんでした。入力はそのまま残しています');return}
  if(nb&&!books.includes(nb))books.push(nb);memos.push(m);draft.placeholder=PH;if(bid){drawPick(bid);$('bq').checked=false}shots.forEach(s=>s.memo=m.id);
  for(const r of replyMore.filter(by)){const l={id:pairKey(r,m.id),a:r,b:m.id,state:'ok',kind:'つづき',why:'いくつかのメモから考えたこと',note:'',created:now};links.push(l);await put('links',l)}
  if(replyTo&&by(replyTo)){const l={id:pairKey(replyTo,m.id),a:replyTo,b:m.id,state:'ok',kind:'つづき',why:'前のメモに、いまの自分から',note:'',created:now};links.push(l);await put('links',l);const t=pref.get('today',null);if(t?.d===today()&&t.id===replyTo)pref.set('today',{...t,reply:m.id})}
  setReply(null);shots=[];audios=[];usedVoice=false;draft.value='';keep();drawShots();$('voice').textContent='';refresh();draw();
  const p=suggestions().find(p=>p.a===m.id||p.b===m.id);p?toast('残しました。つながりそうなメモがあります','見る',()=>openMemo(m.id)):toast('残しました');draft.focus();navigator.storage?.persist?.()}
$('save').onclick=save;draft.onkeydown=e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter')save()};
function reply(id,more=[],q=''){closeDlg();show('write');setReply(id,more,q);draft.focus()}
function setReply(id,more=[],q=''){replyTo=id;replyMore=more;const m=id&&by(id);$('reply').hidden=!m;$('replyto').textContent=q||m&&more.length?q:m?`「${m.text.length>24?m.text.slice(0,24)+'…':m.text}」に、いま思うこと`:''}

/* ---- 写真 → 文字（端末の中だけで処理） ---- */
// 部品は、1ファイル版では埋め込みから、公開版では ocr/ から読む
const PARTS=['engine.js','dict.txt','ort.wasm.gz','det.onnx.gz','rec.onnx.gz'],SIZE=/*SIZE*/0,OCR='/*OCRV*/',KOT='/*KOTV*/';let eng=null,onProg=null;
async function part(n,got,dir='ocr/'){const e=$('d-'+n);let b;if(e)b=Uint8Array.from(atob(e.textContent.trim()),c=>c.charCodeAt(0));
  else{const r=await fetch(dir+n);if(!r.ok)throw Error(n+' '+r.status);const ch=[],rd=r.body.getReader();for(;;){const{done,value}=await rd.read();if(done)break;ch.push(value);got(value.length)}b=new Blob(ch)}
  const o=new Response(b);return n.endsWith('.gz')?new Response(o.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer():o.text()}
function engine(){return eng??=(async()=>{let n=0;const[js,dict,wasm,det,rec]=await Promise.all(PARTS.map(p=>part(p,x=>{n+=x;onProg?.('load',Math.min(1,n/SIZE))}))),w=new Worker(URL.createObjectURL(new Blob([js],{type:'text/javascript'}))),wait=new Map();let id=0;
  const call=(m,tr=[],pr)=>new Promise((ok,ng)=>{wait.set(++id,{ok,ng,pr});w.postMessage({...m,id},tr)}),fail=e=>{eng=null;w.terminate();wait.forEach(x=>x.ng(e));wait.clear()};
  w.onmessage=({data:d})=>{const x=wait.get(d.id);if(!x)return;if('p'in d)return x.pr?.(d.p);wait.delete(d.id);d.err?x.ng(Error(d.err)):x.ok(d)};w.onerror=e=>fail(Error(e.message||'worker'));
  await call({type:'init',wasm,det,rec,dict},[wasm,det,rec]).catch(e=>{fail(e);throw e});return call})().catch(e=>{eng=null;throw e})}
const readPhoto=async(img,pr)=>(await engine())({type:'read',img},[],pr);
function canvas(img,max){const s=Math.min(1,max/Math.max(img.width,img.height)),c=document.createElement('canvas');c.width=Math.round(img.width*s);c.height=Math.round(img.height*s);c.getContext('2d').drawImage(img,0,0,c.width,c.height);return c}
let queue=Promise.resolve();
async function addPhotos(files){for(const f of files){if(!f.type.startsWith('image/'))continue;let img;try{img=await createImageBitmap(f)}catch{toast('この画像は開けませんでした');continue}
  const c=canvas(img,1800),blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.85)),s={id:uid(),blob,img,url:URL.createObjectURL(blob),state:'wait',text:'',p:0};shots.push(s);readShot(s)}keep()}
function readShot(s){s.state='wait';s.p=0;drawShots();queue=queue.then(async()=>{s.state='run';drawShots();const pr=p=>{s.p=p;const e=$('p-'+s.id);if(e)e.value=p};try{
    onProg=(_,p)=>{const e=$('l-'+s.id);if(e)e.textContent='はじめての準備中（一度だけ）';pr(p)};await engine();onProg=null;const e=$('l-'+s.id);if(e)e.textContent='文字を読み取り中';pr(0);
    const d=await readPhoto(s.img,pr),t=d.text.trim();s.low=d.conf<.85;s.state=t?'done':'none';place(s,t);s.img.close?.()}
  catch(e){console.error(e);s.state=navigator.onLine||$('d-engine.js')?'err':'off'}onProg=null;drawShots()})}
async function place(s,t){const old=s.text;s.text=t;if(s.memo){const m=by(s.memo);if(!m||!t)return;await setText(m,old&&m.text.includes(old)?m.text.replace(old,()=>t):[m.text,t].filter(Boolean).join('\n'));m.updated=Date.now();await put('memos',m);refresh();draw();toast('写真の文字をメモに入れました');return}
  const v=voice?voice.base:draft.value,n=old&&v.includes(old)?v.replace(old,()=>t):[v.trimEnd(),t].filter(Boolean).join('\n');if(voice){voice.base=n;draft.value=n+voice.done}else draft.value=n;keep()}
function drawShots(){$('shots').innerHTML=shots.map(s=>`<div><img alt="選んだ写真" src="${s.url}"><div class="grow">${s.state==='run'||s.state==='wait'?`<span id="l-${s.id}">${s.state==='run'?'文字を読み取り中':'順番待ち'}</span><progress id="p-${s.id}" max="1" value="${s.p}"></progress>`:`<span>${{done:s.low?'読み取りました。まちがいが多そうなので見直してください':'読み取りました。上で直せます',none:'文字が見つかりませんでした',err:'読み取れませんでした',off:'読み取りの準備がまだです。ネットにつないで、もう一度押してください'}[s.state]}</span><br>${s.state==='err'||s.state==='off'?`<button class="text" data-re="${s.id}">もう一度読む</button>`:''}`}<button class="text" data-rm="${s.id}">写真をはずす</button></div></div>`).join('')}
$('pic').onclick=()=>$('file').click();$('file').onchange=e=>{addPhotos([...e.target.files]);e.target.value=''};
document.addEventListener('paste',e=>{const f=[...e.clipboardData?.files||[]].filter(f=>f.type.startsWith('image/'));if(f.length&&tab==='write'&&!$('dlg').open){e.preventDefault();addPhotos(f)}});
document.addEventListener('dragover',e=>e.preventDefault());document.addEventListener('drop',e=>{e.preventDefault();if(tab==='write')addPhotos([...e.dataTransfer.files])});

/* ---- 声 → 文字 ---- */
const SR=window.SpeechRecognition||window.webkitSpeechRecognition,LO={langs:['ja-JP'],processLocally:true};let voice=null;
const say=t=>$('voice').textContent=t;
// 対応確認だけで画面ごと落ちるブラウザがあるため、確認中の印を残し、印が残っていたら二度と試さない
const localState=async()=>{if(!SR?.available||pref.get('probe',0))return'unknown';pref.set('probe',1);let s='unknown';try{s=await SR.available(LO)}catch{}pref.set('probe',0);pref.set('local',s);return s};
$('mic').onclick=async()=>{if(voice)return stopVoice();$('mic').disabled=true;try{
  if(!SR)return await startRec('このブラウザは声を文字にできないので、録音で残します');
  const st=await localState();if(st==='available')return startSR(true);
  const ok=pref.get('net',null);if(ok===true&&navigator.onLine)return startSR(false);if(ok===false||!navigator.onLine)return await startRec(navigator.onLine?'':'オフラインなので、録音で残します');
  askVoice(st)}finally{$('mic').disabled=false}};
function askVoice(st){const can=st==='downloadable'||st==='downloading';$('dlg').innerHTML=`<div class="top"><strong class="grow">声の入力</strong><button data-act="close">閉じる</button></div><div class="in">${can?`<div><h3>端末の中だけで文字にする</h3><p>日本語の音声データを一度だけ入れると、次からはオフラインで使えます。</p><p><button class="main" id="v-in">音声データを入れる</button></p></div>`:''}<div><h3>ブラウザの音声認識を使う</h3><p>多くの場合、声はブラウザの提供元（GoogleやAppleなど）に送られて文字になります。</p><p><button id="v-net">これを使う</button></p></div><div><h3>録音だけ残す</h3><p>声はどこにも送らず、メモに録音がつきます。文字にはなりません。</p><p><button id="v-rec">録音にする</button></p></div><p class="sub">設定からいつでも変えられます。</p></div>`;if(!$('dlg').open)$('dlg').showModal();
  if(can)$('v-in').onclick=async e=>{e.target.disabled=true;e.target.textContent='入れています…';let ok=false;try{ok=await SR.install(LO)}catch{}if(ok){closeDlg();startSR(true)}else{e.target.disabled=false;e.target.textContent='もう一度ためす';toast('音声データを入れられませんでした')}};
  $('v-net').onclick=()=>{pref.set('net',true);closeDlg();startSR(false)};$('v-rec').onclick=()=>{pref.set('net',false);closeDlg();startRec('')}}
function live(on){$('mic').textContent=on?'止める':'話す';$('mic').classList.toggle('live',on);draft.readOnly=on;keep()}
function startSR(local){const r=new SR(),v=voice={r,base:draft.value&&!/\n$/.test(draft.value)?draft.value+'\n':draft.value,done:'',on:true};r.lang='ja-JP';r.interimResults=true;r.continuous=!/Android/i.test(navigator.userAgent);if(local)r.processLocally=true;
  let past='',err='';r.onresult=e=>{let t='';for(const x of e.results)t+=x[0].transcript;v.done=past+t;draft.value=v.base+v.done;draft.scrollTop=draft.scrollHeight;usedVoice=true;keep()};
  r.onerror=e=>{if(e.error!=='no-speech'&&e.error!=='aborted'){err=e.error;v.on=false}};
  r.onend=()=>{past=v.done;if(v.on){try{r.start();return}catch{}}if(voice===v){voice=null;live(false)}say(err?({'not-allowed':'マイクが許可されていません。ブラウザの設定で許可してください','network':'ネットにつながらず、文字にできませんでした。設定で録音に切り替えられます','service-not-allowed':'この画面ではブラウザの音声認識を使えません。キーボードのマイクボタンなら声で入力できます','audio-capture':'マイクが見つかりません'}[err]||'声を文字にできませんでした（'+err+'）'):'');v.end?.()};
  try{r.start();live(true);say(local?'聞いています（端末の中だけで処理）':'聞いています（ブラウザの音声認識）')}catch{voice=null;live(false);say('声の入力を始められませんでした')}}
async function startRec(msg){let st;try{st=await navigator.mediaDevices.getUserMedia({audio:true})}catch{say('マイクを使えませんでした。ブラウザの設定で許可してください');return}
  const r=new MediaRecorder(st),ch=[],v=voice={rec:r,base:draft.value,done:''};r.ondataavailable=e=>ch.push(e.data);r.onstop=()=>{st.getTracks().forEach(t=>t.stop());audios.push({id:uid(),blob:new Blob(ch,{type:r.mimeType})});voice=null;live(false);say(`録音 ${audios.length}件をつけました`);v.end?.()};r.start();live(true);draft.readOnly=false;say((msg||'録音しています')+'。録音中も文字を打てます')}
function stopVoice(){const v=voice;if(!v)return;return new Promise(ok=>{v.end=ok;v.on=false;try{v.rec?v.rec.stop():v.r.stop()}catch{ok()}setTimeout(ok,2500)})}

/* ---- 設定・書き出し ---- */
async function settings(){const st=pref.get('local','unknown'),net=pref.get('net',null);$('dlg').innerHTML=`<div class="top"><strong class="grow">設定</strong><button class="main" data-act="close">閉じる</button></div><div class="in">
  <div><h3>バックアップ</h3><p>メモはこのブラウザの中だけにあります。閲覧データを消すと一緒に消えるので、ときどき書き出してください。</p><div class="row"><button class="main" data-act="backup">バックアップを書き出す</button><button data-act="restore">バックアップから戻す</button></div><p class="sub">スマホとPCのメモは自動ではそろいません。移すときは、書き出したファイルをもう一方で「戻す」と合わさります。最後の書き出し：${pref.get('backup',0)?stamp(pref.get('backup',0)):'まだありません'}</p><p><button data-act="txt">文章だけ書き出す（テキスト）</button></p></div>
  <div><h3>声の入力</h3><p>${st==='available'?'端末の中だけで文字にします。':!SR?'このブラウザでは録音だけ使えます。':net===true?'ブラウザの音声認識を使います。':net===false?'録音だけ残します。':'まだ選んでいません。'}</p>${SR&&st!=='available'?'<p><button data-act="voice">選びなおす</button></p>':''}</div>
  ${memos.some(m=>m.sample)?'<div><h3>見本</h3><p><button data-act="unsample">見本のメモを消す</button></p></div>':''}<div><p class="sub">${memos.length}件のメモ。言葉の近さは chiVe（Works Applications、Apache License 2.0）で調べています。写真の文字起こしには PaddleOCR（PP-OCRv6、Apache License 2.0）と ONNX Runtime（MIT License）を使っています。</p></div></div><input id="imp" type="file" accept=".json,application/json" hidden>`;$('dlg').showModal();$('imp').onchange=e=>e.target.files[0]&&restore(e.target.files[0])}
$('openset').onclick=settings;
const dl=(blob,name)=>{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),6e4)};
// スマホでは共有メニュー、PCではダウンロード
async function out(blob,name){if(matchMedia('(pointer:coarse)').matches&&navigator.canShare){const f=new File([blob],name,{type:blob.type});if(navigator.canShare({files:[f]}))try{await navigator.share({files:[f]});return true}catch(e){if(e.name==='AbortError')return false}}dl(blob,name);return true}
const ymd=()=>{const d=new Date;return d.getFullYear()+String(d.getMonth()+1).padStart(2,'0')+String(d.getDate()).padStart(2,'0')};
const b64=b=>new Promise((ok,ng)=>{const r=new FileReader;r.onload=()=>ok(r.result);r.onerror=ng;r.readAsDataURL(b)});
const unb64=u=>{const[h,d]=u.split(',');return new Blob([Uint8Array.from(atob(d),c=>c.charCodeAt(0))],{type:h.slice(5).replace(/;base64$/,'')})};
async function backup(){const parts=[`{"app":"atama-memo","v":1,"memos":${JSON.stringify(memos)},"links":${JSON.stringify(links)},"books":${JSON.stringify(books)},"blobs":[`];(await Promise.all((await all('blobs')).map(async b=>JSON.stringify({id:b.id,data:await b64(b.blob)})))).forEach((s,i)=>parts.push((i?',':'')+s));parts.push(']}');if(!await out(new Blob(parts,{type:'application/json'}),`あたまのメモ-${ymd()}.json`))return;pref.set('backup',Date.now());toast('書き出しました')}
async function restore(f){try{const j=JSON.parse(await f.text());if(j.app!=='atama-memo')throw 0;const ms=j.memos.filter(m=>typeof m.id==='string'&&typeof m.text==='string'&&Number.isFinite(m.created)).filter(m=>!by(m.id)||by(m.id).updated<m.updated).map(m=>({tense:null,updated:m.created,...m,notes:m.notes||[],history:m.history||[],photos:m.photos||[],audio:m.audio||[],src:m.src||[]})),ls=(j.links||[]).filter(l=>!linkOf(l.a,l.b));
  await write('blobs',(j.blobs||[]).map(b=>({id:b.id,blob:unb64(b.data)})));await write('memos',ms);await write('links',ls);await write('books',(j.books||[]).filter(b=>typeof b.id==='string'&&typeof b.title==='string').filter(b=>!(books.find(x=>x.id===b.id)?.updated>=b.updated)));memos=await all('memos');links=await all('links');books=await all('books');drawPick();refresh();closeDlg();toast(`${ms.length}件を戻しました`)}catch(e){console.error(e);toast('このファイルからは戻せませんでした')}}
const plain=ms=>ms.map(m=>`■ ${stamp(m.created)}（${TENSE[tenseOf(m)]}）${cite(m)}\n${m.text}${m.notes.map(n=>`\n　└ ${stamp(n.created)}${n.quote?`「${n.quote}」に`:''}：${n.text}`).join('')}`).join('\n\n');
async function copy(t,msg='コピーしました'){let ok=true;try{await navigator.clipboard.writeText(t)}catch{const a=document.createElement('textarea');a.value=t;($('dlg').open?$('dlg'):document.body).append(a);a.select();ok=document.execCommand('copy');a.remove()}toast(ok?msg:'コピーできませんでした。文章を長押しして選び、コピーしてください');return ok}

/* ---- 見本 ---- */
async function sample(){const now=Date.now(),mk=(d,h,text,notes=[])=>({id:uid(),text,created:new Date(now-d*DAY).setHours(h,12,0,0),updated:now,tense:null,photos:[],audio:[],src:[],history:[],sample:true,notes:notes.map(([q,t,dd])=>({id:uid(),quote:q,start:q?text.indexOf(q):-1,text:t,created:now-dd*DAY}))});
  const s=[mk(92,23,'朝起きるのがつらい。夜更かしのせいで午前中ぜんぜん集中できない。'),mk(61,8,'早起きした日は集中が続いて、企画がすごく捗った。朝の時間は最高かも。',[['朝の時間','だれにも話しかけられないのも大きい',31]]),mk(30,21,'人前で話すのが怖い。会議で意見を言えなくて後悔した。',[['後悔','言えなかったのは準備不足だったからかも',7]]),mk(8,22,'いつか自分のアプリを作りたい。企画を考えている時間がいちばん楽しい。'),mk(2,13,'会議の前に話すことを3つ書いておいたら、ちゃんと言えた。準備したら自信がついた。')];
  const b={...newBook('朝の30分（見本の本）','','read'),sample:true};s.push(Object.assign(mk(5,21,'集中は才能ではなく、始める時間を決めておく準備で決まる。'),{book:b.id,page:'42',quote:true}));
  await write('books',[b]);books.push(b);drawPick();await write('memos',s);memos.push(...s);refresh();draw()}
async function remove(ids){const g=memos.filter(m=>ids.includes(m.id)),gl=links.filter(l=>ids.includes(l.a)||ids.includes(l.b));memos=memos.filter(m=>!g.includes(m));links=links.filter(l=>!gl.includes(l));await write('memos',[],ids);await write('links',[],gl.map(l=>l.id));refresh();closeDlg();
  toast(`${g.length}件を消しました`,'元に戻す',async()=>{memos.push(...g);links.push(...gl);await write('memos',g);await write('links',gl);refresh();draw()})}

/* ---- 操作 ---- */
const redraw=()=>{refresh();cur&&openMemo(cur);draw()};
const act={trainsave:saveTrain,givemode:()=>setGiving(true),giveoff:()=>setGiving(false),give:()=>openGive(pickedIds()),giveone:()=>openGive([cur],cur),other,off(){pref.set('today',{d:today(),off:1});draw();toast('また明日')},noreply(){setReply(null)},sample,more(){limit+=80;draw();},backup,close:closeDlg,back(){openMemo($('dlg').dataset.back)},edit:editMemo,del:()=>remove([cur]),pick:picker,
  unsel(){sel=null;$('notefor').textContent='全体にメモをつける';$('unsel').hidden=true},
  async note(){const t=$('note').value.trim(),m=by(cur);if(!t){$('note').focus();return}m.notes.push({id:uid(),quote:sel?.quote||'',start:sel?sel.start:-1,text:t,created:Date.now()});m.updated=Date.now();await put('memos',m);const y=$('dlg').scrollTop;redraw();$('dlg').scrollTop=y},
  async saveedit(){const m=by(cur);await setText(m,$('et').value.trim());const d=new Date($('ed').value).getTime();if(Number.isFinite(d)&&Math.abs(d-m.created)>=6e4)m.created=d;m.book=$('eb').value||null;m.page=m.book?$('ep').value.trim():'';m.quote=!!m.book&&$('eq').checked;m.updated=Date.now();await put('memos',m);redraw()},
  restore:()=>$('imp').click(),txt:()=>out(new Blob([plain([...memos].reverse())],{type:'text/plain;charset=utf-8'}),`あたまのメモ-${ymd()}.txt`),voice:async()=>askVoice(await localState()),unsample:async()=>{const g=books.filter(b=>b.sample&&!memos.some(m=>m.book===b.id&&!m.sample));books=books.filter(b=>!g.includes(b));await write('books',[],g.map(b=>b.id));drawPick();remove(memos.filter(m=>m.sample).map(m=>m.id))},
  ai:()=>openGive(memos.filter(m=>m.text&&!m.sample).concat(memos.filter(m=>m.text&&m.sample)).slice(0,30).map(m=>m.id),'',true),aitopic:()=>openGive(trailOf(topic).slice(-30).map(m=>m.id),'',true),givelist(){show('write');setGiving(true)},
  answer(){const t=$('ans').value;if(!t.trim()){$('ans').focus();return}const{list,bad}=readAnswer(t,pref.get('asks',[])),ok=list.filter(p=>by(p.a)&&by(p.b)&&!linkOf(p.a,p.b));if(!ok.length){toast(bad?'どのメモについての答えか、わかりませんでした。このアプリから渡した答えを貼ってください':list.length?'もうつなげたか、「ちがう」にしたものだけでした':'「つながり:」で始まる行が見つかりませんでした。答えを最後まで貼ってください');return}
    const k=new Set(ok.map(p=>pairKey(p.a,p.b)));pref.set('aipairs',[...ok,...pref.get('aipairs',[]).filter(p=>!k.has(pairKey(p.a,p.b)))].slice(0,60));draw();toast(`${ok.length}件を読みこみました。「つながっていそうなメモ」で選べます`)}};
document.addEventListener('mousedown',e=>{if(e.target.id==='selbar')e.preventDefault()});
document.addEventListener('click',async e=>{const b=e.target.closest('button,mark[data-n],g[data-open]');if(!b)return;const d=b.dataset;
  if(b.id==='selbar')useSel();else if(d.tab)show(d.tab);else if(d.act)act[d.act]?.();else if(d.open)openMemo(d.open);else if(d.give)togglePick(b);else if(d.train){trainState().mode=d.train;pref.set('train',train);draw()}
  else if(d.n&&getSelection().isCollapsed){document.querySelectorAll('.note.hit').forEach(x=>x.classList.remove('hit'));const n=$('n-'+d.n);n.classList.add('hit');n.scrollIntoView({block:'center'})}
  else if(d.filter){filter=d.filter;draw()}else if(d.topic){topic=d.topic;document.querySelectorAll('[data-topic]').forEach(x=>x.setAttribute('aria-pressed',x===b));drawTrail()}
  else if(d.tense){const m=by(cur);m.tense=d.tense;m.updated=Date.now();await put('memos',m);document.querySelectorAll('[data-tense]').forEach(x=>x.setAttribute('aria-pressed',x===b))}
  else if(d.delnote){const m=by(cur),i=m.notes.findIndex(n=>n.id===d.delnote),[n]=m.notes.splice(i,1);m.updated=Date.now();await put('memos',m);redraw();toast('メモを消しました','元に戻す',async()=>{m.notes.splice(i,0,n);await put('memos',m);redraw()})}
  else if(d.flow||d.flowai||d.noflow){const f=net.flows.find(f=>f.key===(d.flow||d.flowai||d.noflow));if(!f)return;if(d.flowai)openGive(f.ids,'',true);else if(d.flow)reply(f.ids.at(-1),f.ids.slice(0,-1),f.ask);else{pref.set('noflow',[...pref.get('noflow',[]),f.key].slice(-200));draw();toast('この流れはもう出しません','元に戻す',()=>{pref.set('noflow',pref.get('noflow',[]).filter(k=>k!==f.key));draw()})}}
  else if(d.yes){const p=suggestions().find(p=>p.key===d.yes);linkForm(p.a,p.b,p)}
  else if(d.no){const p=suggestions().find(p=>p.key===d.no),l={id:p.key,a:p.a,b:p.b,state:'no',created:Date.now()};links.push(l);await put('links',l);redraw();toast('この組はもう出しません','元に戻す',async()=>{links=links.filter(x=>x!==l);await write('links',[],[l.id]);redraw()})}
  else if(d.link){const l=links.find(l=>l.id===d.link);linkForm(l.a,l.b)}
  else if(d.unlink){const l=links.find(l=>l.id===d.unlink);links=links.filter(x=>x!==l);await write('links',[],[l.id]);redraw();toast('つながりをはずしました','元に戻す',async()=>{links.push(l);await put('links',l);redraw()})}
  else if(d.book)openBook(d.book);else if(d.writein)writeIn(d.writein,d.q);else if(d.delbook)delBook(d.delbook);else if(d.pick)linkForm(cur,d.pick);else if(d.reply)reply(d.reply);
  else if(d.re){const s=shots.find(s=>s.id===d.re);readShot(s)}
  else if(d.rm){shots=shots.filter(s=>s.id!==d.rm);drawShots();keep()}});
document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches?.('g[data-open]')){e.preventDefault();openMemo(e.target.dataset.open)}});
let rz;document.addEventListener('visibilitychange',()=>{const t=pref.get('today',null);if(!document.hidden&&db&&tab==='write'&&!$('dlg').open&&!query&&t&&t.d!==today())draw()});
addEventListener('resize',()=>{clearTimeout(rz);rz=setTimeout(()=>{if(tab==='link'&&memos.length>1&&!$('dlg').open)drawMap(suggestions(),links.filter(l=>l.state==='ok'&&by(l.a)&&by(l.b)))},200)});
(async()=>{draft.value=pref.get('draft','');keep();try{db=await openDb();memos=await all('memos');links=await all('links');books=await all('books')}catch(e){$('main').innerHTML='<div class="empty"><h2>保存場所を開けません</h2><p>プライベートモードをやめるか、ChromeかEdgeで開いてください。いまはメモを残せません。</p></div>';$('save').hidden=true;return}
  refresh();drawPick();const sh=new URLSearchParams(location.search),got=['title','text','url'].map(k=>sh.get(k)).filter(Boolean).join('\n');
  if(got)history.replaceState(null,'',location.pathname);
  const tq=got&&pickQuestion(got);if(tq&&tq!==got)await setTrainQuestion(tq);else if(/https?:\/\//.test(got)){show('book');$('fq').value=got.replace(/\n/g,' ');findBook(got)}else{show('write');if(got){draft.value=[draft.value.trimEnd(),got].filter(Boolean).join('\n');keep()}draft.focus()}
  setTimeout(async()=>{try{loadVec(await part('kotoba.gz',()=>{},'kotoba/'));refresh();if(tab==='link'&&!$('dlg').open&&!$('ans')?.value)draw()}catch(e){console.warn('言葉のデータなしで動かします',e)}},300);if(location.protocol==='https:'&&navigator.serviceWorker){navigator.serviceWorker.register('sw.js').catch(()=>{});navigator.serviceWorker.ready.then(()=>setTimeout(async()=>{ // オフラインでも写真を読めるよう、部品を先に取っておく
    if(navigator.connection?.saveData)return;try{const c=await caches.open(OCR);for(const p of PARTS)if(!await c.match('ocr/'+p))await c.add('ocr/'+p);const k=await caches.open(KOT);if(!await k.match('kotoba/kotoba.gz'))await k.add('kotoba/kotoba.gz')}catch{}},4000))}})();
