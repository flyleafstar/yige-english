import {initFamily,badge as familyBadge,goTo,protect} from './rewards.js';
import {keywords,beginWords} from './keywords.js';
import {encode,exportAudio} from './audio-export.js';
import * as db from './store.js';
import {record,recording,endRecording,stop,play,unlock,onWarning,delay} from './sound.js';
import {recognize,prepare,stopScan} from './scan.js';
import {sentences} from './storyscan.js';
import {icons} from './icons.js';
import {dateKey} from './lessons.js';
const $=sel=>document.querySelector(sel),app=$('#app'),modal=$('#modal');
const uid=()=>crypto.randomUUID();
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=(k,n=21)=>`<svg width="${n}" height="${n}" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.2" aria-hidden="true">${icons[k]||''}</svg>`;
const btn=(action,label,cls='soft',val='',disabled=false,name='')=>`<button type="button" class="${cls}" data-act="${action}" data-key="${esc(val)}" ${disabled?'disabled':''} ${name?'aria-label="'+esc(name)+'"':''}>${label}</button>`;
const pic=(k,cl='')=>`<img class="${cl}" src="art/${k}.webp" alt="">`;
let state,book,entries=[],pos=0,edit=null,busy=false,draft=null,timer,mode='',serial=0,playing=false;
const images=new Map(),url=new URL(location.href);
const total=b=>db.bookLines(b).length,done=b=>db.recordedCount(b);
const current=()=>entries[pos]?.line;
const find=id=>state.books.find(b=>b.id===id);
const storePosition=()=>{try{if(book)localStorage.setItem('lili.read.'+book.id,String(pos))}catch{}};
function notify(s){
 const node=$('#notice');node.textContent=s;node.classList.add('show');clearTimeout(timer);timer=setTimeout(()=>node.classList.remove('show'),3600);
}
function error(e){console.warn(e);notify(e.name==='QuotaExceededError'?'空间不够，请先备份或清理。':e.message||'这次没有成功，请再试一次。')}
onWarning(notify);
function confirmAction(title,note,yes,action){
 modal.innerHTML=`<header><h2>${esc(title)}</h2>${btn('dismiss',icon('x'),'round','','','关闭')}</header><section><p class="desc">${esc(note)}</p><div class="actions">${btn('dismiss','取消')}${btn('confirm',esc(yes),'primary')}</div></section>`;
 modal.querySelector('[data-act=confirm]').onclick=()=>{modal.close();action().catch(error)};
 modal.showModal();
}
function resetImages(){for(const u of images.values())URL.revokeObjectURL(u);images.clear()}
async function imageURL(id){
 if(!images.has(id)){
  const file=await db.clip(id);if(!file)throw Error('缺少绘本原图，请重新导入。');
  images.set(id,URL.createObjectURL(file));
 }
 return images.get(id);
}
function cancelPlayback(){serial++;stop();playing=false}
async function save(next,add=[],remove=[],starIds=state.starIds){
 if(busy)throw Error('正在保存，请稍候。');
 busy=true;
 try{state=await db.save({...state,books:next,starIds},add,remove)}
 finally{busy=false}
}
function header(text,back='shelf',extra=''){
 return `<header class="readerTop"><div class="shell row spread">
 ${btn(back,icon('chevron-left',22)+(back==='home'?'回到首页':'我的书架'),'back')}
 <div class="readerTitle"><img src="art/yige.svg" alt="一格未来"><b>${esc(text)}</b></div><div class="endTools">${familyBadge(state)}${extra}</div>
 </div></header>`;
}
async function shelf(){
 cancelPlayback();book=null;draft=null;entries=[];mode='shelf';edit=null;resetImages();
 history.replaceState(null,'',location.pathname);
 const cards=await Promise.all(state.books.map(async b=>`<article class="shelfCard">
 <button class="bookOpen" data-act="open" data-key="${b.id}"><img src="${await imageURL(b.pages[0].img)}" alt="">
 <span><strong>${esc(b.title)}</strong><small>${b.pages.length} 页 · 已录 ${done(b)} / ${total(b)} 句</small><progress max="${total(b)}" value="${done(b)}"></progress>
 <b>${done(b)===total(b)?'回听绘本':done(b)?'继续跟读':'开始跟读'}${icon('chevron-right',18)}</b></span></button>
 <div class="shelfTools">${btn('export',icon('download',17)+'备份这本书','textBtn',b.id)}${btn('deleteBook',icon('trash-2',18),'round',b.id,false,'删除绘本 '+b.title)}</div></article>`));
 app.innerHTML=header('绘本跟读','home',btn('import',icon('upload',18)+'导入','quiet'))+`<main class="shell library">
 <section class="startBook"><div><h1>把绘本读给家人听</h1><p>拍下正文，先拼读关键词，再逐句录音。读完就能听自己的故事。</p>
 <div class="actions">${btn('add',icon('plus')+'新建绘本','primary')}${btn('import',icon('upload',18)+'导入绘本包','outline')}</div></div>${pic('book')}</section>
 <h2>我的书架 <small>${cards.length} 本</small></h2>
 <div class="shelfGrid">${cards.join('')}</div>
 <p class="quietNote">${cards.length?'绘本照片和声音保存在当前浏览器。换设备或清理浏览器前，请备份。':'书架还是空的。点「新建绘本」，按阅读顺序选择照片。'}</p></main>`;
 window.scrollTo(0,0);
}
function newBook(prior=null){
 cancelPlayback();resetImages();book=null;mode='edit';
 edit={prior,pages:[],title:prior?.title||'',lex:new Set(),loading:false,fail:0};
 if(prior)for(const t of db.bookLines(prior))for(const w of t.text.toLowerCase().match(/[a-z]+/g)||[])edit.lex.add(w);
 showEdit();
}
function showEdit(){
 const e=edit;
 const count=e.pages.reduce((n,p)=>n+p.lines.filter(t=>t.text.trim()).length,0);
 app.innerHTML=header(e.prior?'追加书页':'新建绘本','shelf')+`<main class="shell editorBook">
 <div class="builder"><div><h1>${e.pages.length?'对照图片，看看句子':'选几页绘本，一起读吧'}</h1>
 <p>${e.pages.length?'一行读一句，可以改字、换行分句或调整页序。黄色提示的句子请重点核对。':'按顺序选正文照片，图注也会一起识别。原图和录音仅保存在本机浏览器。'}</p>
 <div class="actions">${btn('photos',icon('images')+(e.pages.length?'继续选照片':'选择正文照片'),'primary')}${btn('capture',icon('camera')+'拍一页','outline')}</div></div>${pic('book')}</div>
 ${e.fail?`<p class="scanIssue">${e.fail} 张图片打不开，请换用 JPG 或 PNG 后再选。</p>`:''}
 ${e.pages.length?`<label class="bookField">书名<input id="bookTitle" value="${esc(e.title)}" placeholder="我的绘本" maxlength="60"></label>
 <div id="sheets">${e.pages.map((p,i)=>`<article class="sheet">
 <button class="sheetPic" data-act="enlarge" data-key="${i}"><img alt="第 ${i+1} 张照片" src="${p.src}"><small>${icon('scan-line',16)} 放大看</small></button>
 <div class="sheetText"><div class="row spread"><b>第 ${i+1} 张</b><div class="row">
 ${btn('moveLeft',icon('arrow-left',17),'round',i,i===0,'往前移')}${btn('moveRight',icon('arrow-right',17),'round',i,i===e.pages.length-1,'往后移')}${btn('drop',icon('x',19),'round',i,false,'移除这一页')}</div></div>
 <p class="checkMsg">${!p.lines.length?'未找到可靠正文。留空会跳过本页，也可以补入句子。':p.lines.some(l=>l.flag)?'请核对第 '+p.lines.flatMap((l,j)=>l.flag?[j+1]:[]).join('、')+' 句':'识别出 '+p.lines.length+' 句'}</p>
 <textarea data-page="${i}" class="${p.lines.some(l=>l.flag)?'flag':''}" aria-label="第 ${i+1} 张的句子" spellcheck="false" lang="en" placeholder="每行一句，留空跳过本页" rows="${Math.min(13,Math.max(4,p.lines.length*2))}">${esc(p.lines.map(t=>t.text).join('\n'))}</textarea></div></article>`).join('')}</div>
 <footer class="buildFoot"><b id="counts">${e.pages.filter(p=>p.lines.length).length} 页 · ${count} 句</b>${btn('build',(e.prior?'添加到书末':'生成绘本')+icon('arrow-right',19),'primary')}</footer>`:''}</main>`;
}
function readChanges(){
 if(!edit||!$('#bookTitle'))return;
 edit.title=$('#bookTitle').value.trim();
 for(const t of document.querySelectorAll('textarea[data-page]')){
  const p=edit.pages[+t.dataset.page],old=p.lines;
  const ss=t.value.split(/\n/).map(x=>x.trim()).filter(Boolean);
  p.lines=ss.map((text,i)=>old.find(l=>l.text===text)||{text,boxes:ss.length===old.length?old[i].boxes:[],flag:false});
 }
}
async function scan(files){
 if(!files.length||!edit||edit.loading)return;
 readChanges();const e=edit;
 if(e.pages.length+files.length+(e.prior?.pages.length||0)>40)return notify('一本最多 40 页，请分成两本。');
 e.loading=true;
 app.innerHTML=header('正在读绘本','cancelScan')+`<main class="shell scanBook"><div><img id="scanning" alt=""><h2 id="scanTitle"></h2>
 <progress max="100" id="pageBar"></progress><p>正在本机识别句子，请保持页面打开。</p>${btn('cancelScan','停止识别','outline')}</div></main>`;
 for(const [i,file] of files.entries()){
  if(e!==edit||!e.loading)return;
  $('#scanTitle').textContent='第 '+(i+1)+' / '+files.length+' 张';
  const progress=n=>{if(e===edit&&e.loading&&$('#pageBar'))$('#pageBar').value=100*(i+n/100)/files.length};
  progress(1);
  try{
   const canvas=await prepare(file);if(e!==edit||!e.loading)return;
   const blob=await new Promise(r=>canvas.toBlob(r,'image/jpeg',.92));
   if(e!==edit||!e.loading)return;
   const img=uid(),src=URL.createObjectURL(blob);images.set(img,src);
   $('#scanning').src=src;
   let lines=[];
   try{
    const data=await recognize(canvas,progress,true);
    if(e!==edit||!e.loading)return;
    lines=sentences(data.rows,canvas.width,canvas.height,e.lex);
   }catch(err){console.warn('Page OCR',err.message)}
   if(e!==edit||!e.loading)return;
   e.pages.push({blob,img,src,lines});progress(100);
  }catch{e.fail++}
 }
 if(edit===e&&e.loading){e.loading=false;showEdit();window.scrollTo(0,0)}
}
async function build(){
 readChanges();
 const pages=edit.pages.filter(p=>p.lines.length);
 if(!pages.length)return notify('请至少保留一个句子。');
 if(pages.some(p=>p.lines.length>100||p.lines.some(l=>l.text.length>500)))return notify('每页最多 100 句，每句最多 500 个字符，请分段。');
 const prior=edit.prior;
 const b={...(prior||{id:uid(),at:Date.now(),completed:[]}),title:edit.title||'我的绘本 '+(state.books.length+1),
  pages:[...(prior?.pages||[]),...pages.map(({img,lines})=>({img,lines}))]};
 await save([b,...state.books.filter(v=>v.id!==b.id)],pages.map(p=>[p.img,p.blob]));
 edit=null;await openBook(b.id,prior?total(prior):0);if(keywords(book).length)openKeys();
 else notify('绘本已保存，点句子听示范。');
}

async function openBook(id,start){
 cancelPlayback();mode='reader';book=find(id);if(!book)return shelf();
 resetImages();draft=null;
 entries=book.pages.flatMap((page,p)=>page.lines.map((line,i)=>({line,p,i,page})));
 const pending=entries.findIndex(t=>!t.line.take);
 let remembered=null;try{remembered=localStorage.getItem('lili.read.'+id)}catch{}
 pos=start??(remembered===null?Math.max(0,pending):+remembered);
 if(!entries[pos])pos=0;
 if(url.searchParams.has('resume')&&pending>=0&&entries[pos].line.take){
  const next=entries.findIndex((t,k)=>k>pos&&!t.line.take);
  pos=next<0?pending:next;
 }
 url.searchParams.delete('resume');
 try{localStorage.setItem('lili.lastBook',id)}catch{}
 for(const page of book.pages)await imageURL(page.img);
 history.replaceState(null,'','reader.html?id='+id);
 window.scrollTo(0,0);render();
}
function openKeys(){
 cancelPlayback();render();
 beginWords(book,async()=>{
  await save(state.books,[],[],[...state.starIds,'words:'+uid()]);
  render();notify('关键词拼完啦！获得 1 颗星，来读句子吧。');
 });
}
function pageIndex(n){return entries.findIndex(e=>e.p===n)}
function imagePage(p,large=false){
 const item=book.pages[p];
 return `<div class="paperImage"><img alt="绘本原图，第 ${p+1} 页" src="${images.get(item.img)}">
 ${item.lines.map((l,i)=>l.boxes.map(box=>`<button type="button" data-act="point" data-key="${pageIndex(p)+i}" class="hotspot ${current()===l?'here':''}" aria-label="听第 ${i+1} 句" style="left:${box[0]*100}%;top:${box[1]*100}%;width:${box[2]*100}%;height:${Math.min(1-box[1],box[3])*100}%"></button>`).join('')).join('')}
 </div>`;
}
function zoom(p){
 modal.className='viewPhoto';
 modal.innerHTML=`<header><b>第 ${p+1} 页</b>${btn('dismiss',icon('x'),'round','','','关闭')}</header><section>${edit?`<img src="${edit.pages[p].src}" alt="放大原图">`:imagePage(p,true)}</section>`;
 if(!modal.open)modal.showModal();
}
function render(){
 if(!book)return;
 const {p,i,page,line}=entries[pos],n=done(book),len=entries.length;
 const ready=n===len,any=!!n,locked=!!draft||recording();
 storePosition();
 const status=playing?(playing==='mine'?'正在播放我的录音':'正在听整本示范'):draft?'听听刚才读得怎么样':line.take?'录音已保存，可以再读一次':'先听一遍，再跟着读';
 const controls=playing?
  btn('stop',icon('square',18)+'停止连播','primary'):
  draft?`${btn('draft',icon('play',20)+'试听','soft')}${btn('redo',icon('rotate-ccw',18)+'重录','outline')}${btn('keep',icon('check',19)+(n+Number(!line.take)===len?'保存录音':'保存并继续'),'primary')}`:
  `${btn('model',icon('volume-2',24)+'听示范','listenModel')}${btn('record',icon('mic',24)+(line.take?'再录一次':'我来读'),'readMic')}${line.take?btn('mine',icon('play',17)+'听我的','soft'):''}`;
 app.innerHTML=header(book.title,'shelf',btn('tools',icon('settings-2',19)+'管理','quiet'))+`
 <main class="shell spreadBook">
 <section class="photoPanel">
 <div class="pagePhoto">${imagePage(p)}${btn('enlarge',icon('scan-line',19)+'放大','zoomBtn',p,locked||!!playing)}</div>
 <div class="pageRail">${btn('go',icon('chevron-left'),'round',pageIndex(p-1),locked||!p,'上一页')}
 <div class="thumbs">${book.pages.map((v,k)=>`<button type="button" class="tiny ${k===p?'active':''}" data-act="go" data-key="${pageIndex(k)}" aria-label="第 ${k+1} 页" ${locked?'disabled':''}><img src="${images.get(v.img)}" alt="">${v.lines.every(l=>l.take)?icon('circle-check',15):''}</button>`).join('')}</div>
 ${btn('go',icon('chevron-right'),'round',pageIndex(p+1),locked||p===book.pages.length-1,'下一页')}</div>
 </section>
 <section class="reading">
 <div class="readingHead row spread"><div class="row">${pic('phones')}<div><small>第 ${p+1} / ${book.pages.length} 页</small><h2>逐句跟读</h2></div></div>
 <div class="bookScore ${ready?'finished':''}">${icon(ready?'award':'mic',18)}${ready?'全部录好啦':('已录 '+n+' / '+len+' 句')}</div></div>
 <div class="keystrip">${btn('keys',icon('audio-lines',18)+'关键词拼读','soft','',locked||!!playing)}<span>${keywords(book).slice(0,4).join(' · ')}</span></div>
 <div class="sentences">${page.lines.map((t,j)=>`<button class="sentence ${j===i?'now':''}" data-act="line" data-key="${pageIndex(p)+j}" ${locked?'disabled':''}><span class="seq">${t.take?icon('check',17):j+1}</span><span lang="en">${esc(t.text)}</span>${j===i?icon('volume-2',22):''}</button>`).join('')}
 </div>
 <div class="recArea">
 <div class="readHint" role="status">${status}</div>
 <div class="readActions">${controls}</div>
 <div class="nextLine">${btn('go',icon('chevron-left',18)+'上一句','quiet',pos-1,locked||pos===0)}
 ${draft?btn('discard','放弃本次','textBtn'):`<small>第 ${pos+1} / ${len} 句</small>`}
 ${btn('go','下一句'+icon('chevron-right',18),'quiet',pos+1,locked||pos===len-1)}</div>
 </div>
 <div class="bookBar"><div class="row spread"><strong>${icon('headphones',21)} 连续播放</strong>
 ${!ready?btn('gap','去没录的句子'+icon('arrow-right',16),'textBtn','',locked):btn('wav','整本 WAV','textBtn','',locked)}
 ${any?btn('saveAudio',icon('download',17)+'导出录音','textBtn exportTakes','',locked):''}</div>
 <div class="wholeActions">${btn('allModel',icon('book-open-text',20)+'听整本示范','outline','',locked)}${btn('allMine',icon('play',18)+(ready?'听我读整本书':any?'听已录 '+n+' 句':'听我的录音'),'primary','',!any||locked)}</div>
 </div>
 </section></main>`;
 reveal();
}
function reveal(){
 const rail=$('.thumbs'),selected=$('.tiny.active'),list=$('.sentences'),focus=$('.sentence.now');
 if(!rail||!focus)return;
 rail.scrollLeft=selected.offsetLeft-rail.clientWidth/2+selected.clientWidth/2;
 rail.scrollTop=selected.offsetTop-rail.clientHeight/2+selected.clientHeight/2;
 if(focus.offsetTop+focus.offsetHeight>list.clientHeight+list.scrollTop||focus.offsetTop<list.scrollTop)list.scrollTop=focus.offsetTop-5;
}
window.addEventListener('resize',()=>requestAnimationFrame(reveal));
function go(n){
 if(!entries[n])return;
 cancelPlayback();pos=n;render();
}
async function audioFor(line,mine){
 if(mine)return db.clip(line.take.id);
 if(line.model)return db.clip(line.model);
 return 'speak:'+line.text;
}
async function listen(mine=false){
 cancelPlayback();const ticket=serial;
 const line=current();if(!line||mine&&!line.take)return;
 const audio=await audioFor(line,mine);if(ticket!==serial)return;
 if(!audio)return notify('找不到这段音频，请尝试重新导入。');
 await play([audio],$(mine?'[data-act=mine]':'[data-act=model]'));
}
async function sequence(kind){
 cancelPlayback();const ticket=serial,own=kind==='mine';
 playing=kind;
 try{
  for(const [index,{line}] of entries.entries()){
   if(own&&!line.take)continue;
   const audio=await audioFor(line,own);
   if(ticket!==serial)return;
   if(!audio)throw Error('有一段声音无法读取，请重新录制。');
   pos=index;render();
   const ok=await play([audio],$('.sentence.now'));
   if(ticket!==serial||!ok)return;
   await delay(380);
   if(ticket!==serial)return;
  }
  if(ticket===serial)notify(own?'我的录音播放完啦！':'示范播放完啦！');
 }finally{if(ticket===serial){playing=false;render()}}
}
function begin(){
 cancelPlayback();
 $('.readHint').textContent='等待麦克风，请允许录音。';
 $('.readActions').innerHTML=btn('cancelMic','取消','outline');
 record(sec=>{
  if(!$('#sec'))$('.readActions').innerHTML=btn('stopMic',icon('square',18)+'停止录音 <span id="sec"></span>','readMic live')+btn('cancelMic','取消','outline');
  $('#sec').textContent=Math.floor(sec)+'s';$('.readHint').textContent='正在录音，读完点停止。每句最多 30 秒。';
 },file=>{draft=file;render()},message=>{render();$('.readHint').textContent=message},30);
}
async function keep(){
 if(!draft)return;
 cancelPlayback();const line=current(),old=line.take,n=done(book),last=entries.length-1;
 const {blob,ext,duration}=draft;
 const take={id:uid(),ext,duration,time:Date.now()};
 const prev=book.completed.slice();line.take=take;
 const full=done(book)===entries.length;
 if(full&&!book.completed.includes(dateKey()))book.completed.push(dateKey());
 const page=entries[pos].page,key='page:'+page.img;
 const award=!old&&page.lines.every(t=>t.take)&&!state.starIds.includes(key);
 try{await save(state.books,[[take.id,blob]],old?[old.id]:[],award?[...state.starIds,key]:state.starIds)}
 catch(e){book.completed=prev;line.take=old;throw e}
 draft=null;
 if(!full)pos=pos===last?entries.findIndex(t=>!t.line.take):pos+1;
 render();
 if(full&&n<entries.length){
  $('#party').innerHTML=Array.from({length:25},(_,i)=>`<i style="left:${Math.random()*100}%;animation-delay:${Math.random()*.45}s;background:${['#dc8d44','#abddba','#47b8be','#f2ca4c'][i%4]}"></i>`).join('');
  setTimeout(()=>$('#party').replaceChildren(),2400);
  modal.className='finish';
  modal.innerHTML=`<section>${pic('sticker0')}<h2>你读完了一本书！</h2><p>${entries.length} 句话都录好了，今天已打卡。${award?'本页获得 1 颗星！':''}</p>
  ${btn('allMine',icon('headphones')+'听我读整本书','primary')}${btn('dismiss','先回到绘本','textBtn')}</section>`;modal.showModal();
 }else notify(award?'这一页录齐了！获得 1 颗星。':'已保存第 '+(entries.findIndex(t=>t.line===line)+1)+' 句');
}
function tools(){
 const line=current();
 modal.className='bookTools';
 modal.innerHTML=`<header><h2>管理绘本</h2>${btn('dismiss',icon('x'),'round','','','关闭')}</header><section>
 <p class="note">第 ${pos+1} 句 · 修改文字时会保留原录音，示范将改用设备的英语声音。</p>
 <textarea id="correction" maxlength="500" lang="en" rows="4">${esc(line.text)}</textarea>
 <div class="row spread">${btn('correct','保存文字','soft')}${line.take?btn('erase','删除这句录音','textBtn'):''}</div>
 <hr>${btn('append',icon('plus')+'追加书页','soft full')}
 ${btn('export',icon('download')+'备份图片、句子和声音','outline full',book.id)}
 <p class="note">备份 ZIP 未加密，请保管好。换设备后在书架点「导入」。</p></section>`;
 modal.showModal();
}

function saveAudio(){
 cancelPlayback();render();
 const takes=items=>items.map(l=>l.take).filter(Boolean);
 const recorded=takes(db.bookLines(book)),p=entries[pos].p,full=recorded.length===entries.length;
 exportAudio(book.title,[
  {label:full?'整本书 · '+recorded.length+' 句':'已录的 '+recorded.length+' 句（跳过未录句）',takes:recorded,suffix:full?'整本':'已录'+recorded.length+'句'},
  {label:'第 '+(p+1)+' 页 · 已录 '+takes(book.pages[p].lines).length+' 句',takes:takes(book.pages[p].lines),suffix:'第'+(p+1)+'页'},
  {label:'仅当前句 · 第 '+(pos+1)+' 句',takes:takes([current()]),suffix:'第'+(pos+1)+'句'}
 ]);
}
async function wav(){
 cancelPlayback();
 const lines=db.bookLines(book);
 if(lines.some(l=>!l.take))throw Error('先把剩下的句子录完吧。');
 busy=true;
 try{
  const blob=await encode(lines.map(l=>l.take),'wav',(i,n)=>{$('.readHint').textContent='正在合成第 '+i+' / '+n+' 句…'});
  db.download(blob,'我的朗读_'+book.title.replace(/[^\u4e00-\u9fffa-zA-Z0-9 -]/g,'_')+'.wav');
  notify('整本朗读已合成，请保存 WAV 文件。');
 }finally{busy=false;render()}
}
async function handle(a,v){
 if(busy||!a)return;
 if(recording()&&!['stopMic','cancelMic'].includes(a))return notify('请先停止录音。');
 if(draft&&!['keep','redo','discard','draft','dismiss','stopMic','cancelMic'].includes(a))return notify('请先保存或放弃这段录音。');
 const n=Number(v);
 if(modal.open&&!['confirm','correct','point','dismiss'].includes(a))modal.close();
 switch(a){
  case 'home':goTo('./');break;
  case 'keys':openKeys();break;
  case 'shelf':
   if(edit?.pages.length)return confirmAction('离开建书页面？','未生成的照片和句子将被丢弃。','离开',shelf);
   await shelf();break;
  case 'open':await openBook(v);break;
  case 'dismiss':modal.close();break;
  case 'append':newBook(book);break;
  case 'add':newBook();break;
  case 'photos':case 'capture':case 'import':$('#'+(a==='import'?'uploadBook':a)).click();break;
  case 'cancelScan':stopScan();edit.loading=false;edit={...edit};showEdit();break;
  case 'moveLeft':case 'moveRight':case 'drop':{
   readChanges();const p=edit.pages.splice(n,1)[0];
   if(a!=='drop')edit.pages.splice(n+(a==='moveLeft'?-1:1),0,p);
   else{URL.revokeObjectURL(p.src);images.delete(p.img)}
   showEdit();break;
  }
  case 'build':await build();break;
  case 'enlarge':zoom(n);break;
  case 'point':case 'line':go(n);if(modal.open)zoom(entries[n].p);await listen();break;
  case 'go':go(n);break;
  case 'gap':go(entries.findIndex(t=>!t.line.take));break;
  case 'stop':cancelPlayback();render();break;
  case 'model':case 'mine':await listen(a==='mine');break;
  case 'allMine':case 'allModel':await sequence(a==='allMine'?'mine':'model');break;
  case 'record':case 'redo':begin();break;
  case 'stopMic':endRecording();$('.readActions').innerHTML='正在整理录音…';break;
  case 'cancelMic':endRecording(true);render();break;
  case 'draft':await play([draft.blob],$('[data-act=draft]'));break;
  case 'discard':cancelPlayback();draft=null;render();break;
  case 'keep':await keep();break;
  case 'tools':cancelPlayback();render();tools();break;
  case 'correct':{
   const text=$('#correction').value.trim(),l=current();
   if(!text)return $('#correction').focus();
   if(text!==l.text){
    const prev={...l};l.text=text;delete l.model;l.flag=false;
    try{await save(state.books,[],prev.model?[prev.model]:[])}catch(e){Object.assign(l,prev);modal.close();throw e}
   }
   modal.close();render();break;
  }
  case 'saveAudio':saveAudio();break;
  case 'wav':await wav();break;
  case 'erase':confirmAction('删除这句录音？','原图和其他句子的录音会保留。','删除录音',async()=>{
   const l=current(),take=l.take;delete l.take;
   try{await save(state.books,[],[take.id])}catch(e){l.take=take;throw e}
   render();
  });break;
  case 'export':cancelPlayback();if(book)render();await db.exportBook(find(v));break;
  case 'deleteBook':confirmAction('删除绘本？','会删除《'+find(v).title+'》、原图和这本书的录音。建议先备份。','删除绘本',async()=>{
   await save(state.books.filter(b=>b.id!==v),[],db.assets(find(v)).map(t=>t[0]));await shelf();
  });break;
 }
}
document.addEventListener('click',ev=>{
 const button=ev.target.closest('button[data-act]');if(!button||button.disabled)return;
 unlock();
 const perform=()=>handle(button.dataset.act,button.dataset.key).catch(error);
 if(!draft&&!recording()&&protect(button.dataset.act,perform))return;
 perform();
});
document.addEventListener('input',ev=>{
 if(!ev.target.matches('[data-page]'))return;
 const texts=Array.from(document.querySelectorAll('textarea[data-page]'),t=>t.value.split(/\n/).filter(s=>s.trim()).length);
 $('#counts').textContent=texts.filter(Boolean).length+' 页 · '+texts.reduce((s,n)=>s+n,0)+' 句';
});
async function importPack(file,auto=false){
 const backup=await db.inspectBackup(file),b=backup.data.books[0];
 if(!b)throw Error('这是单词备份，请在成长档案中导入。');
 if(!auto&&(backup.data.runs.length||backup.data.lessons.length||backup.data.recordings.length||backup.data.books.length!==1))throw Error('完整备份请从首页的「成长档案」导入。');
 if(auto&&(backup.data.runs.length||backup.data.recordings.length||backup.data.lessons.length||backup.data.books.length!==1||done(b)))throw Error('请打开本机绘本包。');
 if(auto)localStorage.setItem('lili.sampleBook',b.id);
 if(!find(b.id))state=await db.merge(state,backup);
 else if(!auto){
  const old=find(b.id);
  if(done(b)>0||b.pages.length!==old.pages.length){
   // Never replace children's takes from another device. Keep the two readings separate.
   return confirmAction('书架上已有这本书','导入为另一个副本，原来的录音会保留。','另存副本',async()=>{
    const fresh=structuredClone(b),blobs=[];fresh.id=uid();fresh.title=b.title.slice(0,54)+'（副本）';
    const move=(id,ext)=>{const key=uid();blobs.push([key,new Blob([backup.files[db.fileFor(id,ext)]],{type:db.mediaType(ext)})]);return key};
    for(const page of fresh.pages){page.img=move(page.img,'jpg');for(const line of page.lines){
     if(line.model)line.model=move(line.model,'mp3');
     if(line.take)line.take.id=move(line.take.id,line.take.ext);
    }}
    await save([fresh,...state.books],blobs);await openBook(fresh.id);
   });
  }
  notify('已打开书架上的《'+old.title+'》。');
 }
 await openBook(b.id);
}
document.addEventListener('change',ev=>{
 const input=ev.target;if(!['photos','capture','uploadBook'].includes(input.id)||!input.files?.length)return;
 const files=[...input.files];input.value='';
 (input.id==='uploadBook'?importPack(files[0]):scan(files)).catch(error);
});
function pause(){
 cancelPlayback();if(recording())endRecording(true);
 if(book&&!busy)render();
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
window.addEventListener('pagehide',pause);
window.addEventListener('pageshow',e=>{if(e.persisted&&!edit&&!draft)location.reload()});
window.addEventListener('beforeunload',ev=>{if(draft||recording()){ev.preventDefault();ev.returnValue=''}});
async function init(){
 state=await db.openStore();state.books??=[];
 initFamily(()=>state,async family=>{state=await db.save({...state,family})},()=>{
  if($('.endTools .coin'))$('.endTools .coin').outerHTML=familyBadge(state);
 });
 
 if(url.searchParams.has('sample')){
  const id=localStorage.getItem('lili.sampleBook');
  if(id&&find(id))return openBook(id);
  const res=await fetch('local/story.zip',{cache:'no-store'});
  if(!res.ok)throw Error('本机没有这本书，请导入绘本包。');
  return importPack(await res.blob(),true);
 }
 if(url.searchParams.has('add'))return newBook();
 if(url.searchParams.has('id'))return openBook(url.searchParams.get('id'));
 await shelf();
}
init().catch(async e=>{if(state)await shelf();else app.textContent='无法读取本机书架，请在普通浏览窗口重试。';error(e)});

