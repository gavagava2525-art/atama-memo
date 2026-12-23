// 本の情報さがし：URLからISBNを読み取り、openBD と Google ブックスに問い合わせる（ページ自体は読まない）
const sum13=d=>(10-[...d.slice(0,12)].reduce((s,c,i)=>s+c*(i%2?3:1),0)%10)%10;
const ok13=d=>/^97[89]\d{10}$/.test(d)&&sum13(d)===+d[12];
const ok10=d=>/^\d{9}[\dX]$/.test(d)&&[...d].reduce((s,c,i)=>s+(c==='X'?10:+c)*(10-i),0)%11===0;
const to13=d=>{const b='978'+d.slice(0,9);return b+sum13(b)};
const half=s=>s.normalize('NFKC');
const unpct=s=>{try{return decodeURIComponent(s)}catch{return s}};
function findIsbn(s){
  for(const m of s.matchAll(/(?<!\d)97[89](?:[-‐–ー ]?\d){10}(?!\d)/g)){const d=m[0].replace(/\D/g,'');if(ok13(d))return d}
  const m=s.match(/isbn\D{0,8}(\d(?:-?\d){8}-?[\dXx])(?![\dA-Za-z])/i)||s.trim().match(/^(\d(?:-?\d){8}-?[\dXx])$/);
  if(m){const d=m[1].replace(/-/g,'').toUpperCase();if(ok10(d))return to13(d)}return''}
function parseBook(input){
  const raw=half(input).trim(),m=raw.match(/https?:\/\/[^\s<>"「」、。]+/);let u=null;try{u=m&&new URL(m[0])}catch{}
  if(!u){const isbn=findIsbn(raw);return{isbn,q:isbn?'':raw,url:''}}
  const h=u.hostname,path=unpct(u.pathname),rest=raw.replace(m[0],' ').replace(/Amazon\S*/gi,' ').replace(/\s+/g,' ').trim();let isbn='',q='';
  const short=/(^|\.)(amzn\.(asia|to|eu)|a\.co)$/.test(h),ama=/(^|\.)amazon\.[a-z.]+$/.test(h);
  if(ama){const a=path.match(/\/(?:dp|gp\/product|gp\/aw\/d|ASIN|product)\/(?:product\/)?([A-Z0-9]{10})(?![A-Z0-9])/i)?.[1]?.toUpperCase();if(a&&ok10(a))isbn=to13(a);
    const t=path.match(/^\/(?:-\/[a-z]{2}\/)?([^/]+)\/dp\//)?.[1];if(t)q=t.replace(/-/g,' ').replace(/\b(ebook|kindle版?)\b/gi,' ').replace(/\s+/g,' ').trim()}
  else if(!short){isbn=findIsbn(path+' '+unpct(u.search));
    const s=/(^|\.)shinchosha\.co\.jp$/.test(h)&&path.match(/^\/book\/(\d{6})(?:\/|$)/);if(!isbn&&s){const b='978410'+s[1];isbn=b+sum13(b)}} // 新潮社はISBNの一部がURLになっている
  return{isbn:isbn||findIsbn(rest),q:q||rest,url:u.href,short}}
const str=v=>typeof v==='string'?v.trim():'';
const people=s=>str(s).split(/(?<=[／/]\S+)\s+/).map(x=>{const[n,r]=x.split(/[／/]/);const y=n.replace(/,?\s*\d{4}-(\d{4})?/g,'').trim();const z=/[ぁ-んァ-ヴ一-龠]/.test(y)?y.replace(/,\s*/g,''):y;return z&&(!r||/^[著作文]/.test(r)?z:`${z}（${r}）`)}).filter(Boolean).join('、');
const ymdText=s=>str(s).replace(/^(\d{4})-?(\d{2})?.*$/,(_,y,m)=>y+'年'+(m?+m+'月':''));
async function getJson(u){const r=await fetch(u,{referrerPolicy:'no-referrer',credentials:'omit',signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error(r.status);return r.json()}
async function openBd(isbn){const x=(await getJson('https://api.openbd.jp/v1/get?isbn='+isbn))?.[0],s=x?.summary;if(!str(s?.title))return[];
  const t=x.onix?.CollateralDetail?.TextContent,d=(Array.isArray(t)?t:[]).filter(c=>/^0[23]$/.test(c?.TextType)).sort((a,b)=>b.TextType-a.TextType)[0];
  return[{title:[str(s.title),str(s.volume)].filter(Boolean).join(' '),author:people(s.author),publisher:str(s.publisher),pub:ymdText(s.pubdate),desc:str(d?.Text),isbn}]}
async function gBooks(q){const j=await getJson('https://www.googleapis.com/books/v1/volumes?country=JP&maxResults=6&q='+encodeURIComponent(q));
  return(Array.isArray(j.items)?j.items:[]).map(i=>i.volumeInfo||{}).filter(v=>str(v.title)).map(v=>({title:[str(v.title),str(v.subtitle)].filter(Boolean).join(' '),author:(Array.isArray(v.authors)?v.authors:[]).filter(a=>typeof a==='string').join('、'),publisher:str(v.publisher),pub:ymdText(v.publishedDate),desc:str(v.description),isbn:v.industryIdentifiers?.find?.(z=>z.type==='ISBN_13')?.identifier||''}))}
// 見つかった候補と、うまくいかなかったかどうかを返す
async function lookupBook(p){let failed=false;const go=async f=>{try{return await f()}catch{failed=true;return[]}};let r=[];
  if(p.isbn){r=await go(()=>openBd(p.isbn));if(!r.length)r=(await go(()=>gBooks('isbn:'+p.isbn))).slice(0,1).map(b=>({...b,isbn:p.isbn}))}
  if(!r.length&&p.q)r=await go(()=>gBooks(p.q));
  return{list:r.map(b=>({...b,url:p.url})),failed}}
