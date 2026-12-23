// 言葉の読み取り：単語・テーマ・気分・時制を拾い、メモどうしのつながりを探す
const STOP=new Set('十分 自分 今日 明日 昨日 感じ 最近 必要 一番 全部 本当 普通 場合 結局 理由 意味 以上 以下 今回 前回 次回 一回 一度 一緒 今度 毎日 何か 何度 多分 絶対 結構 大体 時々 途中 最初 最後 部分 状態 方法 内容 相手 出来 可能 非常 実際 具体 的 メモ コト モノ トコ 去年 来年 今年 先月 来月 今月 先週 来週 今週 将来 以前 当時 午前 午後 全然 確か 大事 大切 人 事 時 物 何 私 僕 俺 方 気 中 前 後 今 日 月 年 回 化 性 上 下 者 的 他 次 分 目 手 所 誰 度 間 奴 様 達 等 用 内 外 個 一 二 三 四 五 六 七 八 九 十 思 言 行 見 来 出 入 持 使 作 考 感 知 聞 書 話 聴 始 終 続 変 違 多 少 大 小 高 低 良 悪 新 早 遅 同 合 付 取 置 立 受 呼 決 要 有 無 為 全 昔 先 週 the and for you that this with not are was have but'.split(' '));
const THEMES={
'仕事':/仕事|会社|職場|上司|部下|同僚|残業|転職|就職|会議|打ち合わせ|営業|取引|プロジェクト|キャリア|起業|副業|独立|働[かきくけこい]/,
'お金':/お金|金銭|貯金|節約|給料|年収|家賃|支払|買い物|値段|投資|借金|収入|支出|稼[いがぎぐげご]/,
'人づきあい':/友達|友人|人間関係|人付き合い|仲間|先輩|後輩|知り合い|人見知り|会話|相談|頼[らりるれ]|断[らりるれ]/,
'家族':/家族|両親|親父|父親|母親|お父さん|お母さん|兄弟|姉妹|子ども|子供|息子|娘|夫婦|実家/,
'恋愛':/恋愛|恋人|彼氏|彼女|結婚|片思い|失恋|告白|デート/,
'体と健康':/健康|体調|病院|運動|筋トレ|ジム|散歩|ランニング|頭痛|腰|肩こり|ダイエット|体重|風邪|疲[れ労]/,
'眠り':/睡眠|眠[いれりるっく]|寝[るたてなれ坊不起付]|寝不足|早起き|夜更かし|昼寝|起きられ/,
'食べること':/食べ|ご飯|ごはん|料理|朝食|昼食|夕食|朝ごはん|コーヒー|カフェ|お酒|自炊/,
'学ぶこと':/勉強|学習|学[びぶんべ]|読書|本を読|授業|試験|資格|英語|覚え|練習/,
'つくること':/アイデア|アイディア|企画|デザイン|作品|制作|創作|作り(?:たい|かけ|方)|絵を|曲|小説|動画|写真|アプリ|発明/,
'時間の使い方':/時間|締め切り|締切|予定|スケジュール|後回し|先延ばし|忙し|余裕|効率|優先/,
'集中':/集中|没頭|気が散|スマホ|だらだら|ダラダラ/,
'習慣':/習慣|日課|ルーティン|三日坊主|毎朝|毎晩|続け|続か|続い/,
'自信と不安':/自信|不安|怖[いくかさ]|緊張|焦[りっるら]|劣等感|比べ|失敗|向いて(?:い)?ない/,
'挑戦':/挑戦|チャレンジ|一歩|踏み出|やってみ|始めたい|目標|夢/,
'住まい':/引っ越|部屋|片付|片づけ|掃除|住[みむん]/,
'遊び':/旅行|旅|ゲーム|映画|音楽|ライブ|趣味|遊[びぶん]|漫画|アニメ/};
const POS=/楽し|嬉し|うれし|好き|良かった|よかった|できた|出来た|最高|面白|おもしろ|幸せ|ワクワク|わくわく|安心|自信|満足|うまくい|上手くい|はかど|捗|感謝|ありがた|すっきり|スッキリ|前向き|気持ちいい/g;
const NEG=/つら|辛[いくか]|しんど|悲し|嫌[だいなにで]|疲れ|不安|怖[いくか]|無理|だめ|ダメ|駄目|できない|できなかった|失敗|後悔|イライラ|いらいら|むかつ|焦[りっる]|めんどう|めんどく|面倒|苦手|寂し|さびし|もやもや|モヤモヤ|続かない|落ち込|眠れない/g;
const FUT=/将来|いつか|来年|来月|来週|明日|これから|目標|予定|つもり|ようと思|年後|(?<![みいがめ重])たい(?![らしへ])|してみよう/g;
const PAST=/昔|以前|あの頃|あのころ|あのとき|あの時|当時|去年|先月|先週|昨日|子どもの頃|子供の頃|学生時代|年前|(?:だっ|てい|かっ)た/g;
const seg=typeof Intl!=='undefined'&&Intl.Segmenter?new Intl.Segmenter('ja',{granularity:'word'}):null;
const K='一-龠々〆ヶ';
function words(t){
  const out=new Map(),list=seg?[...seg.segment(t)].filter(x=>x.isWordLike).map(x=>x.segment):t.match(new RegExp(`[${K}]+|[ァ-ヴー]{2,}|[A-Za-z][A-Za-z0-9+#.-]+`,'g'))||[];
  for(const w of list){
    const m=w.match(new RegExp(`^([${K}]+)[ぁ-ん]*$`));let k;
    if(m)k=m[1];else if(/^[ァ-ヴー]{2,}$/.test(w)||/^[A-Za-z][\w+#.-]+$/.test(w))k=w.toLowerCase();else if(new RegExp(`[${K}]`).test(w))k=w;else continue;
    if(STOP.has(k)||STOP.has(w)||/^[一二三四五六七八九十百千万]+$/.test(k))continue;
    if(!out.has(k))out.set(k,w);
  }
  return out;
}
const hits=(t,re)=>[...t.matchAll(re)];
function mood(t){let s=0;
  for(const m of hits(t,POS))s+=/^.{0,4}(ない|なかった|なく|ません)/.test(t.slice(m.index+m[0].length))?-1:1;
  for(const m of hits(t,NEG))s-=/^.{0,3}(なくな|じゃな|ではな)/.test(t.slice(m.index+m[0].length))?-1:1;
  return Math.sign(s)}
function tense(t){const f=hits(t,FUT).length,p=hits(t,PAST).length;return f>p?'future':p>f?'past':'now'}
function read(m){
  const own=m.train?m.text.replace(LABEL,''):m.text,t=[own,...m.notes.map(n=>n.text)].join('\n'),w=words(t),th=Object.keys(THEMES).filter(k=>THEMES[k].test(t));
  return{w,th,mood:m.quote?0:mood(own),tense:tense(own)}
}
const DAY=864e5,span=ms=>{const d=Math.round(ms/DAY);return d<1?'同じ日':d<14?d+'日':d<60?Math.round(d/7)+'週間':d<365?Math.round(d/30)+'か月':(d/365).toFixed(1).replace('.0','')+'年'};
// 文のうち、その言葉が出てくるあたりを切り出す
function snip(t,re,len=60){
  if(!re){t=t.trim();return t.length>len?t.slice(0,len)+'…':t}
  const s=t.split(/(?<=[。！？!?\n])/).map(x=>x.trim()).filter(Boolean),h=s.find(x=>re&&re.test(x))||s[0]||'';
  if(h.length<=len)return h;const i=re?Math.max(0,h.search(re)-15):0;return(i?'…':'')+h.slice(i,i+len)+(i+len<h.length?'…':'')
}
const rx=s=>new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'i');
const topicRe=k=>k[0]==='#'?THEMES[k.slice(1)]:rx(k);
function guess(a,b,A,B,shared,themes){
  if(a.created>b.created)[a,b,A,B]=[b,a,B,A];
  const s=shared[0]?`「${shared.slice(0,2).map(k=>k.length<2?A.w.get(k):k).join('」と「')}」`:`${themes.slice(0,2).join('と')}`,gap=b.created-a.created,ago=span(gap);
  if(!!a.quote!==!!b.quote)return{kind:'つづき',why:a.quote?`本で読んだ${s}のことが、自分の考えに出てきてるかも`:`前から考えてた${s}のことを、本でも読んでるかも`};
  if(A.mood<0&&B.mood>0)return{kind:'変化',why:`${s}への気持ちが、前より明るくなってるかも`};
  if(A.mood>0&&B.mood<0)return{kind:'変化',why:`${s}、前は前向きだったのに、いまは引っかかってるかも`};
  if(A.tense==='past'&&B.tense==='future')return{kind:'つづき',why:`${s}の経験が、これからやりたいことにつながってるかも`};
  if(/(^|[。\n])(でも|けど|だけど|逆に|とはいえ|一方)/.test(b.text))return{kind:'反対',why:`${s}について、別の見方が出てきてるかも`};
  if(/だから|なので|おかげ|せいで|原因|ので、|からかも/.test(b.text))return{kind:'原因と結果',why:`${s}が、もう片方の理由になってるかも`};
  if(gap>21*DAY)return{kind:'つづき',why:`${ago}たっても${s}を考えてる。大事なことなのかも`};
  return{kind:'似てる',why:`どちらも${s}の話かも`}
}
function connect(memos){
  const R=new Map(memos.map(m=>[m.id,read(m)])),ix=new Map();
  for(const m of memos){const r=R.get(m.id);for(const k of[...r.w.keys(),...r.th.map(x=>'#'+x)]){if(!ix.has(k))ix.set(k,[]);ix.get(k).push(m.id)}}
  const N=memos.length,wt=k=>Math.log(1+N/ix.get(k).length)*(k[0]==='#'?.8:k.length<2?.8:1.2),norm=new Map(),P=new Map();
  for(const m of memos){const r=R.get(m.id);let s=0;for(const k of[...r.w.keys(),...r.th.map(x=>'#'+x)])s+=wt(k)**2;norm.set(m.id,Math.sqrt(s)||1)}
  for(const[k,ids]of ix){if(ids.length<2||ids.length>150)continue;const v=wt(k)**2;
    for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){const key=pairKey(ids[i],ids[j]);let p=P.get(key);if(!p)P.set(key,p={key,a:ids[i],b:ids[j],s:0,shared:[],themes:[]});p.s+=v;k[0]==='#'?p.themes.push(k.slice(1)):p.shared.push(k)}}
  const by=new Map(memos.map(m=>[m.id,m])),all=[...P.values()];
  for(const p of all){p.s/=norm.get(p.a)*norm.get(p.b);p.shared.sort((x,y)=>wt(y)*Math.min(y.length,3)-wt(x)*Math.min(x.length,3))}
  const cnt=new Map(),pairs=[];
  for(const p of all.filter(p=>p.s>.07).sort((x,y)=>y.s-x.s)){
    const x=cnt.get(p.a)||0,y=cnt.get(p.b)||0;if(x>=4&&y>=4)continue;cnt.set(p.a,x+1);cnt.set(p.b,y+1);
    Object.assign(p,guess(by.get(p.a),by.get(p.b),R.get(p.a),R.get(p.b),p.shared,p.themes));pairs.push(p)}
  const topics=[...ix].filter(([k,v])=>v.length>1&&(k[0]==='#'||k.length>1&&!ix.has('#'+k))).sort((a,b)=>b[1].length-a[1].length||b[0].length-a[0].length).slice(0,24).map(([k,ids])=>({k,ids}));
  return{R,pairs,topics}
}
const pairKey=(a,b)=>a<b?a+'|'+b:b+'|'+a;
// 本文を直したとき、言葉につけたメモの位置をずらす
function reanchor(notes,o,n){
  let p=0;while(p<o.length&&p<n.length&&o[p]===n[p])p++;let q=0;while(q<o.length-p&&q<n.length-p&&o[o.length-1-q]===n[n.length-1-q])q++;
  for(const x of notes){if(!x.quote)continue;const e=x.start+x.quote.length;
    if(x.start>=0&&e<=p)continue;if(x.start>=o.length-q&&x.start>=0){x.start+=n.length-o.length;continue}x.start=n.indexOf(x.quote)}
}
