// 深いつながり：文ごとに役割（悩み・うまくいった・望み…）を見分け、言葉の意味の近さで別々のメモをつなぐ
let VEC=null;
function loadVec(buf){const d=new DataView(buf),n=d.getUint32(0,true),dim=d.getUint32(4,true),l=d.getUint32(8,true),list=new TextDecoder().decode(new Uint8Array(buf,12,l)).split('\n'),ix=new Map(),stem=new Map();
  list.forEach((w,i)=>{const k=w.toLowerCase();if(!ix.has(k))ix.set(k,i);const m=w.match(/^([一-龠々]+)[ぁ-ん]+$/);if(m&&!stem.has(m[1]))stem.set(m[1],i)});VEC={n,dim,ix,stem,Q:new Int8Array(buf,12+l,n*dim),memo:new Map()}}
function vecOf(k,s){if(!VEC)return null;const c=VEC.memo;if(c.has(k))return c.get(k);let i=VEC.ix.get(k.length>1?k:s.toLowerCase())??(k===s?undefined:VEC.stem.get(k))??VEC.ix.get(s.toLowerCase())??VEC.ix.get(k)??VEC.stem.get(k),r=null;
  if(i!==undefined){const v=new Float32Array(VEC.dim);let q=0;for(let j=0;j<VEC.dim;j++){v[j]=VEC.Q[i*VEC.dim+j];q+=v[j]*v[j]}q=Math.sqrt(q)||1;for(let j=0;j<VEC.dim;j++)v[j]/=q;r={v,w:.25+.75*Math.log(i+20)/Math.log(VEC.n)}}c.set(k,r);return r}
const dot=(a,b)=>{let s=0;for(let i=0;i<a.length;i++)s+=a[i]*b[i];return s};
// どの話にも出てきて、つなぐ手がかりにならない言葉
const WEAK=new Set('時間 必要 問題 場合 自分 気持 理由 毎回 今回 前回 一番 二つ 三つ 一つ 一日 全体 結果 関係 仕方 言葉 話 一人 意見 本 朝 夜 昼 週間 来週 今週 時 楽 早 書 読 話 入 決 残 進 続 終 始 増 減 足 取 切 上手 他人 普段 平日 週末 数字 原因'.split(' '));
// 言葉がちがっても、同じことを考えているとわかる「考えの型」
const IDEA={
'続けること':/(?<!集中が)続[かけいくき]|三日坊主|習慣|毎日やる|くせにな/,'仕組みで変えること':/仕組み|環境|自動|意志|やる気|くっつけ|別の部屋|別の口座|決めておく|ルールに|セットに/,
'準備すること':/準備|前もって|あらかじめ|下書き|書いておい|用意|練習/,'人前で話すこと':/人前|発表|プレゼン|会議で|会議の|スピーチ|余興|面接|言えな|言えた/,
'はじめの一歩':/何から|始めれば|始められ|最初|小さく|とりかか|手をつけ|一歩/,'人に任せること':/任せ|自分でやって|抱え込|人に頼|頼れな|手伝って/,
'ひらめき':/アイデア|アイディア|ひらめ|思いつ|浮か[ぶん]|発想/,'人と比べること':/比べ|うらやま|劣等感|あの人は|周りは/,'完璧にすること':/完璧|きっちり|100点|70点|こだわりす|細かいところ/,
'後回しにすること':/後回し|先延ばし|ギリギリ|ぎりぎり|締め切り|締切|面倒|めんどう/,'伝えること':/伝え|説明|言い方|教え[るてた]|言葉にす|聞き方/,'選ぶこと':/迷[うっい]|選[ぶべん]|決められ|しぼ[るっり]|どっち/,
'体と頭のつながり':/散歩|歩[くいき]|眠[れっる]|寝[たるて不]|夜更かし|早起き|運動|疲れ/,'断ること':/断[らりるれっ]|引き受け|頼まれ/,'失敗から学ぶこと':/失敗|間違え|やり直|反省|後悔/};
const ROLE={
bad:/できな|出来な|続かな|続けられな|進まな|言えな|わからな|分からな|眠れな|起きられな|足りな|覚えられな|うまくいかな|上手くいかな|しまう|しまった|ちゃう|ちゃった|忘れ(?:る|た|て)|困っ|困る|悩|(?:が|の?は)難し|ばかり(?:で|だ|し)/,
good:/できた|出来た|言えた|書けた|眠れた|起きられた|続いた|続いて|捗っ|はかどっ|うまくいっ|上手くいっ|楽にな|楽だっ|減った|すっきり|スッキリ|よかった|良かった|自信がつ|ほめられ|褒められ|落ち着いた|見つかった|助かった|効いた|集中できる/,
why:/せいで|せいだ|せいか|原因|から(?:だ|かも|、|。|$)|(?:ない|る|た|な)ので|足りな(?:い|か)|だから/,
wish:/(?<![みいがめ重冷])たい(?![らしへ])|目標|つもり|しよう|ようにする|挑戦/,
see:/かもしれない|かも|気がする|気づい|気付い|わかった|分かった|と思う|んだな|大事|つまり|結局|だと思|じゃなくて|ではなく|本当は/,
ask:/[?？]|なぜ|どうして|どうすれば|だろう(?:か|。|$)|なんで/};
const RN={bad:'引っかかり',good:'うまくいった',why:'わけ',wish:'やりたい',see:'気づき',ask:'問い',book:'本の言葉',say:'メモ'};
const tokens=t=>[...[...words(t)].filter(([k])=>!WEAK.has(k)).map(([k,s])=>({k,s,...(vecOf(k,s)||{v:null,w:.7})})),...Object.keys(IDEA).filter(k=>IDEA[k].test(t)).map(k=>({k:'#'+k,s:k,v:null,w:1,idea:1}))];
const SC=new Map();
function sentences(m){const k=(VEC?1:0)+m.text+'\0'+m.notes.map(n=>n.text).join('\0')+m.quote,c=SC.get(m.id);if(c?.k===k)return c.v;const v=parse(m);SC.set(m.id,{k,v});return v}
function parse(m){let lab='';const out=[];for(const line of m.text.split('\n')){const l=line.match(/^【([^】]*)】$/);if(l){lab=l[1];continue}
  for(const t of line.split(/(?<=[。！？!?])/).map(x=>x.trim().replace(/^[・･●\-*]\s*/,'')).filter(x=>x.length>3)){const r=new Set(),mo=mood(t);
    if(m.quote)r.add('book');else{for(const k in ROLE)if(ROLE[k].test(t))r.add(k);if(mo<0)r.add('bad');if(mo>0&&!r.has('wish'))r.add('good');if(r.has('good')&&!ROLE.bad.test(t))r.delete('bad');if(r.has('bad')&&r.has('good'))r.delete(mo<0||!ROLE.good.test(t)?'good':'bad');if(r.has('ask'))for(const k of['good','bad','see'])r.delete(k);
      if(/^問い/.test(lab)){r.clear();r.add('ask')}else if(/^次/.test(lab))r.add('wish');else if(/原因|理由/.test(lab))r.add('why')}
    const w=tokens(t);if(w.length)out.push({t,r,w})}}
  for(const n of m.notes)if(n.text.length>3){const w=tokens(n.text);if(w.length)out.push({t:n.text,r:new Set(['see']),w})}
  return out.slice(0,14)}
// 2つの文の言葉どうしを突き合わせる。近い言葉の組も返して、理由の説明に使う
function match(a,b){let best=null;const half=(A,B,keep)=>{let s=0,q=0;for(const x of A){let m=0,y=null;for(const z of B){const c=x.k===z.k?1:x.v&&z.v?dot(x.v,z.v)*(x.k.length<2||z.k.length<2?.85:1):0;if(c>m){m=c;y=z}}q+=x.w;if(m>=.42){s+=x.w*m;if(keep&&(!best||m*x.w>best.c))best={c:m*x.w,x,y,m}}}return s/q};
  const p=half(a.w,b.w,1),q=half(b.w,a.w),n=Math.min(a.w.filter(x=>!x.idea).length,b.w.filter(x=>!x.idea).length);return{s:Math.sqrt(p*q)*(n<2?.75:1),best}}
const cut=(t,n=26)=>{t=t.replace(/[。]$/,'');return t.length>n?t.slice(0,n)+'…':t};
const bridge=b=>b.x.k===b.y.k?`「${b.x.idea?b.x.s:b.x.k.length>1?b.x.k:b.x.s}」`:`「${b.x.s}」と「${b.y.s}」`;
function relate(a,b,A,B){ // a が古い
  let top=null;const gap=b.created-a.created,add=(s,g,f)=>{const v=s*g;if(!top||v>top.v)top={v,s,...f()}};
  for(const x of A)for(const y of B){const m=match(x,y);if(m.s<.2||!m.best)continue;const q=m.best,has=(r,t)=>x.r.has(r)&&y.r.has(t),same=q.x.k===q.y.k,lit=same&&!q.x.idea,X=`「${cut(x.t)}」`,Y=`「${cut(y.t)}」`,at={x:x.t,y:y.t,by:q};
    if(has('bad','good')&&lit)add(m.s,1.5,()=>({...at,kind:'変化',why:`${X}だったのが、${Y}に変わってきてるかも`,ask:'何が変わったから、うまくいった？'}));
    if(has('good','bad')&&lit)add(m.s,1.35,()=>({...at,kind:'変化',why:`${X}のに、いまは${Y}になってるかも`,ask:'うまくいっていたときと、何がちがう？'}));
    if(has('bad','good')||has('good','bad')){const[u,w]=x.r.has('bad')?[X,Y]:[Y,X];add(m.s,1.35,()=>({...at,kind:'手がかり',why:`${u}の手がかりが、${w}にあるかも`,ask:'同じやり方は、こっちにも使える？'}))}
    if(has('bad','book')||has('book','bad')){const[u,w]=x.r.has('bad')?[X,Y]:[Y,X];add(m.s,1.35,()=>({...at,kind:'手がかり',why:`${u}に、本の${w}が答えてるかも`,ask:'本のとおりだとしたら、まず何を変える？'}))}
    if(has('ask','good')||has('ask','see')||has('ask','book')||has('good','ask')||has('see','ask')||has('book','ask')){const[u,w]=x.r.has('ask')?[X,Y]:[Y,X];add(m.s,1.4,()=>({...at,kind:'手がかり',why:`${u}という問いに、${w}が答えかけてるかも`,ask:'これで答えになってる？ 足りないのは何？'}))}
    if(has('wish','bad')&&!x.r.has('bad')||has('bad','wish')&&!y.r.has('bad')){const[u,w]=x.r.has('wish')?[X,Y]:[Y,X];add(m.s,1.3,()=>({...at,kind:'壁',why:`${u}の前に、${w}が立ちはだかってるかも`,ask:'先に片づけるなら、どっち？'}))}
    if(has('bad','bad')&&gap>10*DAY)add(m.s,1.25,()=>({...at,kind:'くり返し',why:`${span(gap)}あいて、また${bridge(q)}で引っかかってるかも`,ask:'2回に共通しているきっかけは？'}));
    if(has('why','why')&&!same)add(m.s,1.25,()=>({...at,kind:'同じもと',why:`${X}と${Y}は、別の話に見えて、もとは同じかも`,ask:'ひとつ直すと、両方変わる？'}));
    if(has('see','book')||has('book','see')||has('book','good')||has('good','book')){const[u,w]=x.r.has('book')?[Y,X]:[X,Y];add(m.s,1.2,()=>({...at,kind:'裏づけ',why:`自分で気づいた${u}を、本も${w}と言ってるかも`,ask:'本とちがうところは、どこ？'}))}
    if(has('bad','see')||has('see','bad')){const[u,w]=x.r.has('bad')?[X,Y]:[Y,X];add(m.s,1.25,()=>({...at,kind:'手がかり',why:`${u}の手がかりが、${w}という気づきにあるかも`,ask:'気づいたことを、ここで試すとしたら？'}))}
    if(has('bad','ask'))add(m.s,1.2,()=>({...at,kind:'つづき',why:`${X}という引っかかりが、${Y}という問いになってきてるかも`,ask:'この問いに、いま答えるとしたら？'}));
    if((has('good','wish')||has('see','wish'))&&!y.r.has('bad'))add(m.s,1.15,()=>({...at,kind:'つづき',why:`${X}が、${Y}の土台になるかも`,ask:'前にうまくいったことを、どう生かす？'}));
    if(has('good','good'))add(m.s,1.1,()=>({...at,kind:'同じもと',why:`うまくいくときは、いつも${bridge(q)}がからんでるかも`,ask:'自分がうまくいく条件を、ひとことで言うと？'}));
    add(m.s,.9,()=>({...at,kind:'似てる',why:same?`どちらも${bridge(q)}の話かも`:`言葉はちがうけど、${bridge(q)}で近い話をしてるかも`,ask:'いっしょにすると、何が言える？'}))}
  return top}
const DEEPMAX=500;
function deepen(net,memos,no=new Set()){
  const ms=[...memos].sort((a,b)=>b.created-a.created).slice(0,DEEPMAX).filter(m=>m.text),S=new Map(ms.map(m=>[m.id,sentences(m)])),D=VEC?.dim||0;
  const C=ms.map(m=>{const v=new Float32Array(D);for(const s of S.get(m.id))for(const w of s.w)if(w.v)for(let i=0;i<D;i++)v[i]+=w.v[i]*w.w;const n=Math.sqrt(dot(v,v))||1;return v.map(x=>x/n)}),I=ms.map(m=>[...new Set(S.get(m.id).flatMap(s=>s.w.filter(w=>w.idea).map(w=>w.k)))]);
  const lex=new Map(net.pairs.map(p=>[p.key,p])),near=ms.map(()=>[]),cand=new Map();
  ms.forEach((a,i)=>{for(let j=i+1;j<ms.length;j++){const c=dot(C[i],C[j])+(I[i].some(k=>I[j].includes(k))?.25:0);if(c>.3||lex.has(pairKey(a.id,ms[j].id))){near[i].push([c,j]);near[j].push([c,i])}}});
  near.forEach((l,i)=>l.sort((x,y)=>y[0]-x[0]).slice(0,14).forEach(([,j])=>{const k=pairKey(ms[i].id,ms[j].id);if(!no.has(k))cand.set(k,[ms[i],ms[j]])}));
  const out=[];for(const[key,[p,q]]of cand){const[a,b]=p.created<=q.created?[p,q]:[q,p],t=relate(a,b,S.get(a.id),S.get(b.id));if(!t||t.v<.3)continue;const o=lex.get(key);out.push({shared:[],themes:[],...o,key,a:a.id,b:b.id,s:t.v+(o?Math.min(.15,o.s*.3):0),deep:true,...t,s0:t.s})}
  for(const p of net.pairs)if(no.has(p.key))continue;else if(!cand.has(p.key)||(!out.some(o=>o.key===p.key)&&p.shared.some(k=>k.length>1&&!WEAK.has(k))&&p.s>.12))out.push({...p,s:p.s*.6});
  out.sort((x,y)=>y.s-x.s);const n=new Map(),pairs=out.filter(p=>{const x=n.get(p.a)||0,y=n.get(p.b)||0;if(x>=4||y>=4)return false;n.set(p.a,x+1);n.set(p.b,y+1);return true});
  return{...net,pairs,flows:flows(ms,out,S)}}
// 3件以上をまとめて、ひとつの考えの流れとして読む
function flows(ms,E,S){const by=new Map(ms.map(m=>[m.id,m])),G=new Map();for(const e of E){if(e.s<.3||!e.deep)continue;for(const[x,y]of[[e.a,e.b],[e.b,e.a]]){if(!G.has(x))G.set(x,new Map());G.get(x).set(y,e)}}
  const used=new Set(),out=[];for(const e of E){if(e.s<.38||!e.deep||used.has(e.a)||used.has(e.b))continue;const g=[e.a,e.b];
    while(g.length<6){let b=null;for(const x of g)for(const[y]of G.get(x)||[]){if(g.includes(y)||used.has(y))continue;const l=g.map(z=>G.get(z)?.get(y)?.s||0),s=l.reduce((p,q)=>p+q,0)/g.length,mx=Math.max(...l);if((s>.18||g.length<3&&mx>.4)&&(!b||s>b.s))b={y,s}}if(!b)break;g.push(b.y)}
    if(g.length<3)continue;g.forEach(x=>used.add(x));out.push(tell(g.map(x=>by.get(x)).sort((a,b)=>a.created-b.created),G,S));if(out.length>3)break}
  // 話題がちがっても、同じ「考えの型」が3回以上出ていれば、またいで読む
  for(const k of Object.keys(IDEA)){const g=ms.filter(m=>S.get(m.id).some(s=>s.w.some(w=>w.k==='#'+k))).slice(0,6);if(g.length<3||out.some(f=>g.filter(m=>f.ids.includes(m.id)).length>=g.length*.6))continue;const f=tell(g.reverse(),G,S,k);if(new Set(f.steps.map(s=>s.role)).size>1)out.push(f)}
  return out.filter(f=>!out.some(g=>g!==f&&g.name===f.name&&(g.ids.length>f.ids.length||g.ids.length===f.ids.length&&g.key<f.key))).sort((a,b)=>b.pt-a.pt).slice(0,6)}
const KEY=new Set(['仕組みで変えること','準備すること','はじめの一歩','体と頭のつながり','伝えること','人と比べること']);
function tell(ms,G,S,idea){const cnt=new Map(),steps=ms.map(m=>{const near=ms.filter(o=>o!==m).map(o=>G.get(m.id)?.get(o.id)).filter(Boolean),L=S.get(m.id),sc=s=>near.reduce((n,e)=>n+((e.x===s.t||e.y===s.t)?e.s:0),0)+(s.r.size?.05:0)+(idea&&s.w.some(w=>w.s===idea&&w.idea)?9:0),s=[...L].sort((a,b)=>sc(b)-sc(a))[0]||{t:m.text,r:new Set()};
      return{id:m.id,created:m.created,t:s.t,role:['book','ask','good','bad','wish','see','why'].find(r=>s.r.has(r))||'say'}});
  for(const m of ms)for(const e of G.get(m.id)?.values()||[])if(e.by&&ms.some(o=>o.id===(e.a===m.id?e.b:e.a)))for(const w of[e.by.x,e.by.y])if(w.k.length>1)cnt.set(w.idea?w.s:w.k,(cnt.get(w.idea?w.s:w.k)||0)+e.s*(w.idea?1.3:1));
  const names=[...cnt].sort((a,b)=>b[1]-a[1]).map(x=>x[0]),name=idea||(IDEA[names[0]]?names[0]:names.filter(n=>!IDEA[n]).slice(0,2).join('と'))||'ひとつの流れ',all=r=>steps.filter(s=>s.role===r),q=s=>`「${cut(s.t,32)}」`,bad=all('bad')[0],goods=all('good').slice(-2),good=goods.at(-1),book=all('book').at(-1),wish=all('wish').at(-1),see=all('see').at(-1),ask=all('ask').at(-1);
  let tx=bad?`${q(bad)}で引っかかってた。`:ask?`${q(ask)}と考えてた。`:wish?`${q(wish)}と思ってた。`:'',end,q1;
  if(good)tx+=`${tx?'でも':''}${goods.map(q).join('と')}のときは、うまくいってる。`;if(book)tx+=`本にも${q(book)}とあった。`;if(!good&&!book&&see)tx+=`${q(see)}とも書いてる。`;
  const key=KEY.has(name);
  if((bad||ask)&&good){end=key?`鍵は「${name}」かも。`:`${bad?'引っかかりをほどく':'問いに答える'}やり方を、もう自分で見つけてるのかも。`;q1=key?`いま困っていることに「${name}」を使うなら、どこから？`:'うまくいったときにあって、引っかかったときになかったものは？'}
  else if(bad&&(book||see)){end='考えはもうあって、まだ試していないだけかも。';q1='いちばん小さく試すなら、何をする？'}
  else if(bad&&wish){end=`${q(wish)}に進む前の壁になってるかも。`;q1='この壁は、なくすもの？ よけて通れるもの？'}
  else if(good&&wish&&!tx.includes(q(wish))){end=`${q(wish)}にも、同じやり方が使えるかも。`;q1='うまくいった条件を、次も用意できる？'}
  else if(all('bad').length>2){end=`${all('bad').length}回とも、同じところで引っかかってるかも。`;q1='毎回そこにあるものは、何？'}
  else if(good){end=key?`うまくいくときは「${name}」がからんでるかも。`:'自分に合うやり方が見えてきてるかも。';q1='自分がうまくいく条件を、ひとことで言うと？'}
  else{end='別々に書いたけど、ひとつの考えになりかけてるかも。';q1=`${steps.length}つを、ひとことでまとめると？`}
  return{key:ms.map(m=>m.id).sort().join(),ids:ms.map(m=>m.id),name,steps,tx,end,ask:q1,pt:new Set(steps.map(s=>s.role)).size+steps.length*.4+(idea?0:.5)}}

/* ---- Claudeに深く読んでもらい、答えをつながりとして戻す ---- */
const deepAsk=(code,n)=>`以下は、私が別々のときに書いた${n}件のメモです。表面の言葉ではなく、奥でつながっている考えを見つけてください。
1. 一見ちがう話なのに、根っこが同じもの（なぜそう言えるか、メモの言葉を引用して）
2. あるメモの悩みに、別のメモがもう答えているもの
3. 食いちがっているところと、両方が成り立つとしたら何が条件か
4. 全体から見える、私の考え方のくせと、まだ自分で気づいていなそうなこと
5. 次に考えるとよい問いをひとつ
推測は推測と書いてください。無理につなげなくていいです。

最後に、私のメモアプリに戻せるよう、見つけたつながりを次の形で1行ずつ書いてください（記号もそのまま）。
回答コード: ${code}
つながり: 1+3 | 手がかり | つまりどういうことか（60字以内） | 考える問い
2つ目は「似てる・つづき・変化・反対・原因と結果・手がかり・壁・くり返し・裏づけ・同じもと」から選んでください。

`;
function readAnswer(t,asks){t=half(t).replace(/[*`]/g,'');const code=t.match(/回答コード\s*:\s*([a-z0-9]{4})/i)?.[1]?.toLowerCase(),a=code?asks.find(x=>x.code===code):asks.at(-1);if(!a)return{list:[],bad:'code'};const list=[];
  for(const l of t.split('\n')){const m=l.match(/つながり\s*:\s*([\d\s+&,、と\[\]]+)\|(.+)/);if(!m)continue;const n=[...new Set((m[1].match(/\d+/g)||[]).map(Number))].filter(i=>i>0&&i<=a.ids.length),[kind='',why='',ask='']=m[2].split('|').map(x=>x.trim());if(!why)continue;for(let i=1;i<n.length;i++)list.push({a:a.ids[n[i-1]-1],b:a.ids[n[i]-1],kind,why:why.slice(0,200),ask:ask.slice(0,200)})}
  return{list}}
