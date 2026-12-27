import {attribution} from './stories.js';
import {storyFor} from './story-data.js';
import {defaults,dateKey} from './lessons.js';

let db;
function read(key){
 return new Promise((resolve,reject)=>{
   const req=db.transaction('data').objectStore('data').get(key);
   req.onsuccess=()=>resolve(req.result);
   req.onerror=()=>reject(req.error);
 });
}
// Carry completed tasks forward once for families who already used the demo.
function withStars(state){
 if(!state||state.starIds)return state;
 const ids=new Set();
 for(const r of state.runs)r.counts.forEach((n,i)=>{if(n===r.words.length)ids.add('level:'+r.id+':'+i)});
 for(const b of state.books||[])for(const p of b.pages)if(p.lines.every(l=>l.take))ids.add('page:'+p.img);
 return {...state,starIds:[...ids]};
}
export const latest=async()=>withStars(await read('state'));
export async function clip(id){
 const stored=await read('clip:'+id);
 return stored?.bytes?new Blob([stored.bytes],{type:stored.type}):stored;
}
export async function openStore(){
 db=await new Promise((resolve,reject)=>{
   const req=indexedDB.open('lili-phonics',1);
   req.onupgradeneeded=()=>req.result.createObjectStore('data');
   req.onerror=()=>reject(req.error);
   req.onsuccess=()=>resolve(req.result);
 });
 db.onversionchange=()=>db.close();
 return await latest()||{starIds:[],rev:0,current:defaults[0].id,lessons:[],runs:[],recordings:[],guide:true};
}
// Commit the recording and its index together. Never overwrite a newer state from another tab.
export async function save(state,add=[],remove=[]){
 // Some WebKit contexts reject blobs in IndexedDB. Serialize before opening the transaction.
 const buffered=await Promise.all(add.map(async ([id,blob])=>[id,{type:blob.type,bytes:await blob.arrayBuffer()}]));
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('data','readwrite'), store=tx.objectStore('data');
  const req=store.get('state'),next={...state,rev:state.rev+1};
  let conflict=false;
  req.onsuccess=()=>{
    if((req.result?.rev||0)!==state.rev){conflict=true;tx.abort();return}
    for(const [id,data] of buffered)store.put(data,'clip:'+id);
    for(const id of remove)store.delete('clip:'+id);
    store.put(next,'state');
  };
  tx.oncomplete=()=>{
   resolve(next);
   window.dispatchEvent(new CustomEvent('yige:write',{detail:next.rev}));
  };
  tx.onabort=()=>reject(new Error(conflict?'另一个页面更新了档案，请刷新后继续。':'未能保存，请检查设备剩余空间。'));
 });
}
export function download(blob,name){
 const a=document.createElement('a'),u=URL.createObjectURL(blob);
 a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),45000);
}
export const fileName=r=>r.day+'_'+r.word+'_'+r.id.slice(0,8)+'.'+r.ext;
export async function makePack(state,privateCopy=false){
 const files={'lili.json':fflate.strToU8(JSON.stringify({format:'lili-1',...(privateCopy?{vault:familySnapshot(state)}:{}),paths:state.paths||[],books:state.books||[],lessons:state.lessons,runs:state.runs,recordings:state.recordings},null,2))};
 if(state.books?.some(storyFor))files['Storybooks-Credits.txt']=fflate.strToU8(attribution);
 for(const r of state.recordings){
   const b=await clip(r.id);
   if(!b)throw Error('找不到 '+r.word+' 的录音，备份未完成。');
   files[r.day+'/'+fileName(r)]=new Uint8Array(await b.arrayBuffer());
 }
 for(const book of state.books||[]){
  if(!checkBook(book))throw Error('绘本内容不完整，请检查后再导出。');
  for(const [id,ext] of assets(book)){
   const blob=await clip(id);
   if(!blob)throw Error('缺少绘本图片或声音，备份未完成。');
   files[fileFor(id,ext)]=new Uint8Array(await blob.arrayBuffer());
  }
 }
 const zip=fflate.zipSync(files,{level:0});
 return new Blob([zip],{type:'application/zip'});
}
export async function backup(state,name){
 download(await makePack(state),name||'一格英语_成长档案_'+dateKey()+'.zip');
}
const idOk=s=>typeof s==='string'&&/^[a-z0-9-]{1,50}$/.test(s);
const word=s=>typeof s==='string'&&/^[a-z]{2,12}$/.test(s);
const day=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s);
const lesson=l=>l && idOk(l.id)&&typeof l.title==='string'&&l.title.length<=28&&Array.isArray(l.words)&&l.words.length>0&&l.words.length<=8&&l.words.every(word)&&new Set(l.words).size===l.words.length;
const run=r=>lesson(r)&&idOk(r.course)&&day(r.day)&&Number.isSafeInteger(r.time)&&Array.isArray(r.counts)&&r.counts.length===3&&r.counts.every(x=>Number.isInteger(x)&&x>=0&&x<=r.words.length)&&Array.isArray(r.missed)&&r.missed.length<=r.words.length&&r.missed.every(w=>r.words.includes(w))&&Number.isInteger(r.self)&&r.self>=0&&r.self<=8;
const take=r=>idOk(r.id)&&idOk(r.run)&&word(r.word)&&day(r.day)&&Number.isSafeInteger(r.time)&&Number.isFinite(r.duration)&&r.duration>0&&r.duration<60&&['m4a','webm','ogg','wav'].includes(r.ext);
export async function inspectBackup(file){
 if(file.size>250*1024*1024)throw Error('请使用小于 250 MB 的备份。');
 let limit=0,files,data;
 try{
  files=fflate.unzipSync(new Uint8Array(await file.arrayBuffer()),{filter:f=>{
   limit+=f.originalSize;
   if(limit>260*1024*1024||f.originalSize>18*1024*1024||f.compression!==0)throw Error();
   return /^books\/[a-z0-9-]{1,50}\.(jpg|mp3|m4a|webm|wav|ogg)$/.test(f.name)||/^(lili\.json|\d{4}-\d\d-\d\d\/[a-z\d_-]+\.(m4a|webm|wav|ogg))$/.test(f.name);
  }});
  data=JSON.parse(fflate.strFromU8(files['lili.json']));
  data.books??=[];data.paths??=[];
  if(!Array.isArray(data.books)||!data.books.every(checkBook))throw Error();
  if(!Array.isArray(data.paths)||data.paths.length>data.books.length||new Set(data.paths.map(p=>p.id)).size!==data.paths.length||!data.paths.every(p=>validPath(p,data.books)))throw Error();
  const refs=new Set(data.recordings.map(r=>r.id));
  for(const b of data.books)for(const [id,ext] of assets(b)){
   if(refs.has(id)||!files[fileFor(id,ext)]?.length)throw Error();
   refs.add(id);
  }
  if(data.format!=='lili-1'||!data.lessons.every(lesson)||!data.runs.every(run)||!data.recordings.every(take))throw Error();
  for(const r of data.recordings)if(!files[r.day+'/'+fileName(r)]?.length)throw Error();
 }catch{throw Error('备份格式不对或录音不齐，请选择由一格英语导出的原始 ZIP 文件。')}
 return {data,files};
}
export function merge(state,{data,files}){
 const fresh=(a,b)=>{const ids=new Set(a.map(x=>x.id));return b.filter(x=>!ids.has(x.id)&&ids.add(x.id))};
 const lessons=fresh([...defaults,...state.lessons],data.lessons);
 const runs=fresh(state.runs,data.runs);
 const records=fresh(state.recordings,data.recordings);
 const books=fresh(state.books||[],data.books);
 const latest=(a,b)=>b.time-a.time;
 const paths=[...(state.paths||[]),...data.paths.filter(p=>books.some(b=>b.id===p.id))];
 const next={...state,paths,books:[...books,...(state.books||[])],lessons:[...state.lessons,...lessons],runs:[...runs,...state.runs].sort(latest),recordings:[...records,...state.recordings].sort(latest)};
 const adds=records.map(r=>[r.id,new Blob([files[r.day+'/'+fileName(r)]],{type:'audio/'+(r.ext==='m4a'?'mp4':r.ext)})]);
 for(const b of books)for(const [id,ext] of assets(b))adds.push([id,new Blob([files[fileFor(id,ext)]],{type:mediaType(ext)})]);
 const used=new Set([...state.recordings.map(r=>r.id),...(state.books||[]).flatMap(b=>assets(b).map(a=>a[0]))]);
 if(adds.some(([id])=>used.has(id)))throw Error('存在重复的图片或声音编号，请使用原始备份。');
 return save(next,adds);
}

// A book references JPEG pages, optional offline reading models and the child's
// recordings. Binary data live alongside word clips in the same atomic store.
export const bookLines=b=>b.pages.flatMap(p=>p.lines);
export const recordedCount=b=>bookLines(b).filter(l=>l.take).length;
export const storyDays=s=>[...new Set((s.books||[]).flatMap(b=>b.completed||[]))];
export function assets(book){
 return book.pages.flatMap(p=>[[p.img,'jpg'],...p.lines.flatMap(l=>[
  ...(l.model?[[l.model,'mp3']]:[]),...(l.take?[[l.take.id,l.take.ext]]:[]),...(l.first?[[l.first.id,l.first.ext]]:[])
 ])]);
}
function validPath(p,books){
 const book=books.find(b=>b.id===p.id);
 if(!book||!day(p.start))return false;
 const len=bookLines(book).length;
 const validWords=r=>Array.isArray(r.words)&&r.words.length>0&&r.words.length<=250&&r.words.every(word)&&new Set(r.words).size===r.words.length&&
  [r.missed,r.assisted].every(a=>Array.isArray(a)&&a.length<=r.words.length&&a.every(w=>r.words.includes(w)));
 return Array.isArray(p.parts)&&p.parts.length===3&&p.parts.every(a=>Array.isArray(a)&&a.length>0&&a.length<=len&&a.every(i=>Number.isInteger(i)&&i>=0&&i<len))&&
  Array.isArray(p.log)&&p.log.every(r=>day(r.day)&&([2,3,5,6].includes(r.k)?r.words===undefined&&r.missed===undefined&&r.assisted===undefined:[0,1,4,7].includes(r.k)&&validWords(r)))&&
  Array.isArray(p.drafts)&&p.drafts.length<=4&&p.drafts.every(r=>[0,1,4,7].includes(r.k)&&validWords(r)&&Number.isInteger(r.i)&&r.i>=0&&r.i<r.words.length);
}
const validAudio=t=>idOk(t.id)&&Number.isSafeInteger(t.time)&&['wav','m4a','webm','ogg'].includes(t.ext)&&Number.isFinite(t.duration)&&t.duration>0&&t.duration<65;
function checkBook(b){
 return b&&idOk(b.id)&&typeof b.title==='string'&&b.title.length<=100&&Array.isArray(b.completed)&&b.completed.every(day)&&
  Number.isSafeInteger(b.at)&&Array.isArray(b.pages)&&b.pages.length>0&&b.pages.length<=40&&b.pages.every(p=>
   idOk(p.img)&&Array.isArray(p.lines)&&p.lines.length>0&&p.lines.length<=100&&p.lines.every(l=>
    typeof l.text==='string'&&l.text.length>0&&l.text.length<=500&&Array.isArray(l.boxes)&&l.boxes.every(r=>Array.isArray(r)&&r.length===4&&r.every(v=>Number.isFinite(v)&&v>=0&&v<=1))&&
    (!l.model||idOk(l.model))&&(!l.take||validAudio(l.take))&&(!l.first||l.take&&validAudio(l.first))));
}
export function fileFor(id,ext){return 'books/'+id+'.'+ext}
export function mediaType(ext){
 return ({jpg:'image/jpeg',mp3:'audio/mpeg',wav:'audio/wav',webm:'audio/webm',m4a:'audio/mp4',ogg:'audio/ogg'})[ext];
}
export async function exportBook(b,paths=[]){
 return backup({books:[b],paths:paths.filter(p=>p.id===b.id),lessons:[],runs:[],recordings:[]},'一格英语_绘本_'+b.title.replace(/[^\u4e00-\u9fff\w -]/g,'_')+'.zip');
}
// Confidential settings are intentionally outside both the portable and the
// encrypted formats. An automatic backup key may encrypt but cannot decrypt.
export function readAuto(){return read('vault:auto')}
export function writeAuto(value,expected){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('data','readwrite'),s=tx.objectStore('data');
  const r=s.get('vault:auto');
  r.onsuccess=()=>{
   if(expected&&r.result?.id!==expected)return;
   if(value)s.put(value,'vault:auto');else s.delete('vault:auto');
  };
  tx.oncomplete=()=>resolve();
  tx.onabort=()=>reject(Error('无法保存自动存档设置。'));
 });
}
function familySnapshot(state){
 return {version:4,created:Date.now(),starIds:state.starIds,current:state.current,
  gifts:state.family?.gifts||[],history:state.family?.history||[],guide:state.guide};
}
export function restorePlan(state,{data,files}){
 const v=data.vault;
 const gift=g=>g&&idOk(g.id)&&typeof g.name==='string'&&g.name.length<=128&&Number.isInteger(g.cost)&&g.cost>=1&&g.cost<=9999;
 if(!v||v.version!==4||!Number.isSafeInteger(v.created)||!Array.isArray(v.starIds)||!v.starIds.every(k=>typeof k==='string'&&k.length<200)||
    !Array.isArray(v.gifts)||!v.gifts.every(g=>gift(g)&&(!g.photo||typeof g.photo==='string'&&/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(g.photo)))||
    !Array.isArray(v.history)||!v.history.every(g=>gift(g)&&Number.isSafeInteger(g.time))||
    v.history.reduce((n,g)=>n+g.cost,0)>new Set(v.starIds).size)throw Error('家庭存档格式不完整。');
 const fresh=(items,prior)=>{
  const ids=new Set(prior.map(t=>t.id));
  return items.filter(t=>!ids.has(t.id)&&ids.add(t.id));
 };
 const records=fresh(data.recordings,state.recordings);
 const adds=records.map(t=>[t.id,new Blob([files[t.day+'/'+fileName(t)]],{type:mediaType(t.ext)})]);
 const used=new Set([...state.recordings.map(r=>r.id),...(state.books||[]).flatMap(b=>assets(b).map(a=>a[0]))]);
 for(const {id} of records){
  if(used.has(id))throw Error('录音编号冲突，请在新设备恢复。');
  used.add(id);
 }
 const books=[],paths=[],existing=state.books||[],bookIds=new Set(existing.map(b=>b.id));
 let copies=0;
 for(const book of data.books){
  const prior=existing.find(b=>b.id===book.id);
  const path=data.paths.find(p=>p.id===book.id);
  const sid=v.created+'-'+book.id;
  if(existing.some(b=>b.vaultCopy===sid)||prior&&JSON.stringify(prior)===JSON.stringify(book)&&
   JSON.stringify(state.paths?.find(p=>p.id===book.id))===JSON.stringify(path))continue;
  const next=structuredClone(book);
  if(bookIds.has(book.id)){
   copies++;
   next.id=crypto.randomUUID();next.vaultCopy=sid;
   next.title=book.title.slice(0,80)+' · 存档副本';
  }
  bookIds.add(next.id);
  const move=(id,ext)=>{
   const target=used.has(id)?crypto.randomUUID():id;
   used.add(target);adds.push([target,new Blob([files[fileFor(id,ext)]],{type:mediaType(ext)})]);
   return target;
  };
  for(const p of next.pages){
   p.img=move(p.img,'jpg');
   for(const l of p.lines){
    if(l.model)l.model=move(l.model,'mp3');
    for(const kind of ['take','first'])if(l[kind])l[kind].id=move(l[kind].id,l[kind].ext);
   }
  }
  books.push(next);
  if(path)paths.push({...path,id:next.id});
 }
 const lessons=fresh(data.lessons,[...state.lessons,...defaults]),runs=fresh(data.runs,state.runs);
 const next={...state,books:[...books,...existing],paths:[...paths,...state.paths||[]],
   recordings:[...records,...state.recordings].sort((a,b)=>b.time-a.time),
   runs:[...runs,...state.runs].sort((a,b)=>b.time-a.time),lessons:[...lessons,...state.lessons]};
 const empty=!state.starIds.length&&!state.family?.history?.length&&!state.family?.gifts?.length&&!existing.length&&!state.runs.length&&!state.lessons.length&&!state.recordings.length;
 if(empty){
  next.starIds=[...new Set(v.starIds)];
  next.family={...state.family,gifts:v.gifts.map(({id,name,cost,photo})=>({id,name,cost,photo:photo||''})),history:v.history.map(({id,name,cost,time})=>({id,name,cost,time}))};
  next.guide=v.guide!==false;
  if(idOk(v.current))next.current=v.current;
 }
 return {next,adds,empty,copies,count:books.length,clips:records.length+books.reduce((n,b)=>n+recordedCount(b),0),date:v.created,lessons:lessons.length,runs:runs.length};
}
