// 思考トレーニング：問いやズレを、順番に考えて1件のメモとして残す。選んだメモだけをAIに渡す
const TRAIN={
q:{name:'問いを考える',lead:'答えを調べる前に、まず自分の頭で考えます。',f:[
['問い','今日の問いを貼る（ニュースごと貼っても、問いだけ取り出します）'],
['自分の答え','まず言い切る。あとで変えてもいい'],
['そう考えた理由','数字や、自分が見たことは入っている？'],
['答えがまちがっているとしたら','どこが崩れると、答えが変わる？'],
['次に確かめること','だれに聞く？ 何を調べる？ ひとつだけ']]},
gap:{name:'予想とのズレを考える',lead:'外れたことより、なぜそう見たのかを残します。',f:[
['予想と実際','予想は〇〇、実際は〇〇。記録を貼ってもOK'],
['なぜそう予想した？','そのとき見ていたもの、決め手にしたもの'],
['ズレた原因','見落とし？ 思いこみ？ 知らなかった？'],
['次はどう見る','次に同じ場面が来たら、最初に確認すること']]}};
const LABEL=/^【[^】\n]*】$/gm; // 見出しは自分の言葉ではないので、つながりの計算から外す
// ニュース全文を貼ったときは、最後の「今日の問い」の見出しより後ろだけを使う
function pickQuestion(t){const m=[...t.matchAll(/^[^\n一-龠ぁ-んァ-ヴ]*今日の問い(?=[\s*】」：:]|$)[*】」：:\s]*/gm)].at(-1);return m?t.slice(m.index+m[0].length).replace(/\*\*/g,'').trim()||t:t}
let train=null;
const trainState=()=>train??={mode:'q',q:[],gap:[],...pref.get('train',{})};
const trainReady=()=>{const s=trainState();return s[s.mode].some((v,i)=>i&&v?.trim())};
function drawTrain(m){const s=trainState(),T=TRAIN[s.mode],done=memos.filter(x=>x.train);
  m.innerHTML=`<section class="train">${head('考える',T.lead)}<div class="seg" role="group" aria-label="何を考えるか">${Object.entries(TRAIN).map(([k,v])=>`<button data-train="${k}" aria-pressed="${s.mode===k}">${v.name}</button>`).join('')}</div>
  ${T.f.map(([l,p],i)=>`<div><label for="tr-${i}">${l}</label><textarea id="tr-${i}" rows="${i?3:2}" placeholder="${p}">${esc(s[s.mode][i]||'')}</textarea></div>`).join('')}
  <div class="row"><span class="sub grow">全部うめなくても残せます。書きかけは消えません。</span><button id="trsave" class="main" data-act="trainsave"${trainReady()?'':' disabled'}>残す</button></div></section>
  <section>${head('これまでに考えたこと')}${done.slice(0,30).map(x=>memoBtn(x,null,1)).join('')||'<p class="empty sub">残すと、ここに並びます。ふつうのメモと同じように、つながりやバックアップにも入ります。</p>'}</section>`;
  T.f.forEach((_,i)=>{const e=$('tr-'+i),fit=()=>{e.style.height='auto';e.style.height=e.scrollHeight+3+'px'};fit();
    e.oninput=()=>{s[s.mode][i]=e.value;pref.set('train',s);$('trsave').disabled=!trainReady();fit()};
    if(!i&&s.mode==='q')e.onpaste=ev=>{const t=ev.clipboardData?.getData('text/plain')||'',q=pickQuestion(t);if(q===t)return;ev.preventDefault();e.setRangeText(q,e.selectionStart,e.selectionEnd,'end');e.oninput()}})}
// 書きかけの答えがあれば、別の問いと混ざらないよう先にメモとして残す
async function setTrainQuestion(t){const s=trainState();s.mode='q';show('think');if(s.q[0]?.trim()===t)return;if(trainReady()){await saveTrain();if(trainReady())return;toast('書きかけの考えをメモに残して、新しい問いを入れました')}s.q[0]=t;pref.set('train',s);draw()}
async function saveTrain(){if(!trainReady())return;const s=trainState(),k=s.mode,now=Date.now();$('trsave').disabled=true;
  const text=TRAIN[k].f.map(([l],i)=>s[k][i]?.trim()&&`【${l}】\n${s[k][i].trim()}`).filter(Boolean).join('\n\n');
  const m={id:uid(),text,train:k,created:now,updated:now,tense:null,book:null,page:'',quote:false,photos:[],audio:[],notes:[],history:[],src:['考える']};
  try{await write('memos',[m])}catch{$('trsave').disabled=false;toast('保存できませんでした。入力はそのまま残しています');return}
  memos.push(m);s[k]=[];pref.set('train',s);refresh();draw();$('page').scrollIntoView();toast('残しました','Claudeに渡す',()=>openGive([m.id]));navigator.storage?.persist?.()}

/* ---- 選んだメモだけをClaudeに渡す ---- */
const GIVE='以下は、私が選んだメモです。遠慮なくツッコんでください。\n1. 根拠が弱いところ、見落としているところ\n2. 反対の立場から見ると、どう言えるか\n3. 次に考えるとよい問いをひとつ\nメモの言葉を引用しながら、推測は推測と書いてください。\n\n';
let giving=false;const picked=new Set();
const pickedIds=()=>[...picked].filter(by);
const giveBar=()=>{const n=pickedIds().length;return`<span class="grow">${n?n+'件を選んでいます':'渡すメモを選んでください'}</span><button data-act="giveoff">やめる</button><button class="main" data-act="give"${n?'':' disabled'}>Claudeに渡す</button>`};
function setGiving(on){giving=on;picked.clear();draw()}
function togglePick(b){const id=b.dataset.give;picked.has(id)?picked.delete(id):picked.add(id);b.setAttribute('aria-pressed',picked.has(id));$('givebar').innerHTML=giveBar()}
// 渡す前に中身をそのまま見せ、消したり直したりできるようにする
function openGive(ids,back='',deep=false){const ms=ids.map(by).filter(Boolean).sort((a,b)=>a.created-b.created),d=$('dlg'),code=Math.random().toString(36).slice(2,6).padEnd(4,'0');if(!ms.length)return;cur=null;sel=null;d.dataset.back=back;
  d.innerHTML=`<div class="top"><strong class="grow">Claudeに渡す</strong><button data-act="${back?'back':'close'}">やめる</button><button class="main" id="gocopy">コピーする</button></div><div class="in"><div><p>${ms.length}件のメモです。コピーして、Claudeのチャットに貼ってください。${deep?'返ってきた答えは「つながり」の下に貼ると戻せます。':''}</p><p class="sub">貼った内容はClaudeのサービスに送られます。人の名前や、仕事で知った外に出せないことは、ここで消してください。元のメモは変わりません。${ms.some(m=>m.photos.length||m.audio.length)?'写真と録音は入りません。':''}</p><label for="gt">渡す内容</label><textarea id="gt" rows="16">${esc(deep?deepAsk(code,ms.length)+ms.map((m,i)=>`[${i+1}] ${plain([m])}`).join('\n\n'):GIVE+plain(ms))}</textarea></div></div>`;
  if(!d.open)d.showModal();d.scrollTop=0;
  $('gocopy').onclick=async()=>{if(!await copy($('gt').value,'コピーしました。Claudeのチャットに貼ってください'))return;if(deep)pref.set('asks',[...pref.get('asks',[]),{code,ids:ms.map(m=>m.id)}].slice(-20));giving=false;picked.clear();closeDlg()}}
