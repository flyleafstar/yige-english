import {vaultPanel,vaultBanner,startAuto} from './vault.js';
import {coach,enabled as coachOn} from './coach.js';
import {library,credits,chooseStory,snippet,shortcut,challenge} from './library.js';
import {studio} from './voice-panel.js';
import {initFamily,badge as familyBadge,goalBanner,goTo,protect} from './rewards.js';
import {selectedBook,stations,stationData,pathFor,dateFor,snapshot,nextStep,planDays} from './journey.js';
import {keywords} from './keywords.js';
import {exportAudio} from './audio-export.js';
import {collect,plan} from './plan.js';
import {defaults,simple,focus,units,hasLongA,blendable,isTarget,tokens,shuffle,options,dateKey,week,stickers,stages} from './lessons.js';
import * as db from './store.js';
import {unlock,play,stop,pronounce,blend,guide,record,endRecording,recording,unitSound,onWarning} from './sound.js';
import {prepare,recognize,stopScan} from './scan.js';
import {icons} from './icons.js';

const $=s=>document.querySelector(s),app=$('#app'),modal=$('#modal');
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=(n,size=21,fill=false)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" fill="${fill?'currentColor':'none'}" aria-hidden="true">${icons[n]||''}</svg>`;
const art=(name,cls='')=>`<img class="${cls}" alt="" draggable="false" src="art/${name}.webp">`;
const action=(a,v='')=>`data-do="${a}" data-v="${esc(v)}"`;
const btn=(a,body,cls='soft',v='',label='')=>`<button class="${cls}" ${action(a,v)} ${label?'aria-label="'+esc(label)+'" title="'+esc(label)+'"':''}>${body}</button>`;
const soundBtn=(word,cls='listenBtn')=>btn('hear',icon('volume-2',23),cls,word,'听 '+word);
const uid=()=>crypto.randomUUID();
const dateLabel=d=>d.replace(/^(\d+)-(\d+)-(\d+)$/,(_,y,m,x)=>`${y} 年 ${+m} 月 ${+x} 日`);
const timeLabel=t=>new Date(t).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false});
const pageArgs=new URL(location.href).searchParams;
let state,view=pageArgs.has('library')?'books':pageArgs.has('cloud')?'archive':'home',noticeTimer,writing=false,game,editor,stream,pending,filterWord='';
const courses=()=>[...state.lessons,...defaults];
const lesson=()=>courses().find(l=>l.id===state.current)||defaults[0];
const complete=r=>r.counts.every(n=>n===r.words.length);
const days=()=>[...new Set([...state.runs.filter(complete).map(r=>r.day),...db.storyDays(state),...planDays(state),...state.starIds.filter(id=>id.startsWith('fun:')).map(id=>id.slice(-10))])].sort();
const earned=r=>r?r.counts.filter(n=>n===r.words.length).length:0;
const currentRun=(l=lesson())=>state.runs.find(r=>r.course===l.id&&r.day===dateKey());
const cue=n=>state.guide?guide(n):null;
function notify(message){
 if(modal.open){
  let note=modal.querySelector('.dialogNote');
  if(!note){note=document.createElement('div');note.className='dialogNote';note.setAttribute('role','status');modal.querySelector('section').append(note)}
  note.textContent=message;note.scrollIntoView({block:'nearest'});return;
 }
 const box=$('#notice');box.textContent=message;box.classList.add('show');
 clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>box.classList.remove('show'),3500);
}
onWarning(notify);
async function commit(change,adds=[],remove=[]){
 if(writing)return false;
 writing=true;
 try{state=await db.save({...state,...change},adds,remove);return true}
 catch(e){notify(e.message);return false}
 finally{writing=false}
}
function celebrate(){
 const p=$('#party');clearTimeout(celebrate.timer);
 p.innerHTML=Array.from({length:27},(_,k)=>`<i style="left:${Math.random()*100}%;background:${['#ffc43b','#6ec8fd','#63c6a0','#fc8359'][k%4]};animation-delay:${Math.random()*.5}s;transform:rotate(${k*41}deg)"></i>`).join('');
 celebrate.timer=setTimeout(()=>p.replaceChildren(),2300);
}
function showModal(title,body,cls=''){
 modal.className=cls;
 modal.innerHTML=`<header><h2 id="modalTitle">${title}</h2>${btn('close',icon('x',23),'round','','关闭')}</header><section>${body}</section>`;
 if(!modal.open)modal.showModal();
}
function stopCamera(){stream?.getTracks().forEach(t=>t.stop());stream=null}
function close(){
 stopCamera();stopScan();editor=null;pending=null;stop();modal.close();modal.replaceChildren();
}
modal.addEventListener('cancel',e=>{e.preventDefault();close()});
function confirmBox(title,body,a,v='',text='确定',danger=false){
 showModal(title,`<p class="desc">${body}</p><div class="actions">${btn('close','取消')}${btn(a,text,danger?'danger':'primary',v)}</div>`,'narrow');
}
function header(){
 const nav=[['home','compass','今日冒险'],['books','book-open','我的课程'],['reader','book-open-text','绘本跟读'],['archive','medal','成长档案']];
 return `<div class="top"><div class="wrap bar">
  ${btn('nav','<img src="art/yige.svg" alt="" draggable="false" title="一格未来">一格英语','brand','home')}
  <nav>${nav.map(([v,i,s])=>btn('nav',icon(i,21)+s,view===v?'selected':'',v)).join('')}</nav>
  <div class="tools">${familyBadge(state)}${btn('coach',icon('audio-lines',19)+'陪读','coachTag topCoach','','AI 陪读老师')}${btn('studio',icon(state.guide?'volume-2':'volume-x',22),'round','','声音设置与试听')}
  ${btn('create',icon('camera',21)+'拍照建课','primary camera')}</div>
 </div></div>`;
}
function navigate(page='home'){
 stop();endRecording(true);game=null;$('#party').replaceChildren();
 if(modal.open)close();
 const u=new URL(location.href);
 u.searchParams.delete('coach');u.searchParams.delete('cloud');
 if(page==='books')u.searchParams.set('library','');else u.searchParams.delete('library');
 history.replaceState(null,'',u);
 view=page;filterWord='';$('#notice').classList.remove('show');
 draw();window.scrollTo(0,0);
}
function draw(){
 app.innerHTML=header()+`<main class="wrap page ${view}">${view==='books'?books():view==='archive'?archive():home()+shortcut()}</main>`;
 if(view==='books'){
  credits();
  const selected=$('.storyRow button[aria-pressed=true]'),row=selected.parentElement;
  row.scrollLeft=selected.offsetLeft-(row.clientWidth-selected.clientWidth)/2;
 }
 if(view==='home')loadCover($('[data-cover]'));
}
const stars=n=>[0,1,2].map(i=>`<span class="star ${i<n?'lit':''}">${icon('star',21,true)}</span>`).join('');
function courseHeading(l){
 const parts=l.title.match(/^(.+?) · (\d+)\/(\d+)$/);
 const name=parts?parts[1]:l.title,match=name.match(/^(短元音|长元音|字母组合) ([a-z]{1,3})$/);
 const title=match?`${match[1]} <b>${match[2]}</b> 大冒险`:esc(name);
 const series=parts?`<span class="series">第 ${parts[2]} / ${parts[3]} 课</span>`:'';
 return {title,series,long:!match&&name.length>7};
}
function wordTiles(l,story=false){
 const rule=focus(l.words);
 const example=w=>units(w).map(g=>{
  const target=(story&&hasLongA(w)||rule==='长元音 a')?isTarget(w,g):rule.endsWith(' '+g);
  return target?'<em>'+g+'</em>':g;
 }).join('');
 const words=l.words.slice(0,story?5:4);
 const length=words.join('').length;
 return `<div class="wordline ${length>17?'dense':''} ${length>25?'packed':''}">
  ${btn(story?'routeVoice':'preview',icon('volume-2',24),'playWords','','播放本课单词')}
  ${words.map(w=>btn('hear',example(w),'wordTile',w,'听 '+w)).join('')}
  ${!story&&l.words.length>4?btn('nav','+'+(l.words.length-4),'moreWords','books','查看课程中的全部单词'):''}
 </div>`;
}
let forceWords=false;
try{forceWords=sessionStorage.getItem('lili.homeMode')==='words'}catch{}
function setMode(words){
 forceWords=words;
 try{sessionStorage.setItem('lili.homeMode',words?'words':'plan')}catch{}
}
function goStation(book,k){
 setMode(false);
 goTo('./reader.html?id='+encodeURIComponent(book.id)+'&step='+k);
}
function routeHome(book){
 const path=pathFor(state,book),stats=snapshot(path);
 const next=nextStep(path),k=next<0?6:next,task=stationData(book,path,k);
 const today=stats.days.includes(dateKey()),due=dateFor(path,k);
 const caption=next<0?'七站完成':today&&due>dateKey()?'下一任务':today?'继续挑战':'今日任务';
 const cta=next<0?'听我的书':today&&due>dateKey()?'提前练习':task.start;
 const title=next<0?'故事读完啦':task.title;
 const tokenLabel=task.words.length?task.words.length+' 个词':(task.left.length||task.indices.length)+' 句';
 const preview=task.words.length&&k!==4?wordTiles({words:task.words},true):
 `<div class="routeSubtitle">${btn('routeVoice',icon('volume-2',22),'round','','听任务提示')}<span>${k===4?'听一听，把单词补完整':task.left.length?'先听示范，再录下自己的声音':'跟着声音，让书页自己翻动'}</span></div>`;
 return `<section class="hero routeHero"><div class="horizon wrap"><div class="copy">
  <div class="tagline"><span class="pennant">${icon('flag',17,true)} ${caption}</span><span class="series">第 ${k+1} / 7 站</span><span class="timing">${icon('clock-3',17)} 约 ${task.mins} 分钟</span></div>
  <h1 class="${title.length>=7?'routeLong':''}">${title.replace(/(\d+)/,'<b>$1</b>')}</h1>
  <div class="routeBookLabel"><strong>${esc(book.title)}</strong><i>·</i>${tokenLabel}</div>
  ${preview}
  <div class="heroBtns">${btn('trip',icon('play',22,true)+cta,'sun',k)}${btn('mode',icon('shuffle',17)+'单词闯关','quiet','words')}</div>
 </div></div><div aria-hidden="true" class="bookScene">${art('book')}</div>
 <svg class="ridge" aria-hidden="true" viewBox="0 0 1440 50" preserveAspectRatio="none"><path fill="#fffdf4" d="M0 15Q90 42 226 27T480 26T775 28T1090 25T1310 24T1440 14V51H0Z"/></svg></section>
 <div class="wrap dashboard routeGrid"><section class="trail">
 <div class="sectionTitle"><h2>${art('sticker6')}七天绘本计划</h2>${btn('report','家长报告'+icon('chevron-right',17),'textBtn',book.id)}</div>
 <div class="routeStops">${stations.map(([name,short,artwork],i)=>{
  const ok=stats.completed.includes(i),active=i===next,d=dateFor(path,i);
  const label=ok?'已完成':active?'下一站':d<dateKey()?'可补练':Number(d.slice(5,7))+'/'+Number(d.slice(8));
  return `<button class="stopCard ${active?'current':''} ${ok?'passed':''}" ${action('trip',i)} aria-label="第 ${i+1} 站 ${name} ${label}">
   <span>${art(artwork)}<i>${ok?icon('check',14):i+1}</i></span><strong>${short}</strong><small>${label}</small></button>`;
 }).join('')}</div>
 <div class="routeFoot"><span><b>${stats.completed.length} / 7</b> 站</span><progress max="7" value="${stats.completed.length}"></progress>
 <span>${next<0?'全程完成，点一站再练':today?'今天已打卡，明天见！':'每天一站，也可以自由选'}</span></div>
 </section>${checkin()}${readingCard()}</div>`;
}
function report(book){
 const plan=pathFor(state,book),s=snapshot(plan),next=nextStep(plan);
 const count=db.recordedCount(book),total=db.bookLines(book).length;
 const lines=db.bookLines(book),comparable=lines.map((l,i)=>l.first?i:-1).filter(i=>i>=0);
 const metric=(name,n)=>`<span><strong>${n}</strong>${name}</span>`;
 const last=plan.log.at(-1);
 const summary=!keywords(book).length?'绘本中没有适合拼读的词。打开绘本，在管理里核对英文句子。':!last?'从第一站开始，按拼读、听音和跟读的顺序练习。':s.trouble.length?
 '下次先听这几个词，再试着拼一遍。':'最近完成了「'+(stations[last.k]?.[0]||'错词再练')+'」。'+(next<0?'一起听孩子读完整个故事吧。':'下一站练习「'+stationData(book,plan,next).title+'」。');
 showModal('家长报告',`<h3>${esc(book.title)}</h3>
 <p class="planNote">${plan.start.replaceAll('-','.')} 起 · 这本绘本的练习记录</p>
 <div class="routeStats">${metric('完成任务',s.completed.length+' / 7')}${metric('计划打卡',s.days.length+' 天')}${metric('已录句子',count+' / '+total)}${metric('首次选对',s.attempts?s.right+' / '+s.attempts:'待练习')}</div>
 <p class="planNote">首次选对只统计听音和补音块两站首轮的第一选择，使用提示的题不算独立答对。录音不评发音分数。</p>
 <div class="routeTip"><b>${s.trouble.length?'再练一练':'陪练建议'}</b><p>${summary}</p>
 ${s.trouble.length?`<div>${s.trouble.map(w=>btn('hear',icon('volume-2',16)+w,'outline',w)).join('')}</div>${btn('revisit','再练这组词'+icon('arrow-right',17),'primary full',book.id)}`:''}</div>
 ${comparable.length?`<details class="routeLog comparisons"><summary>听听前后变化 · ${comparable.length} 句</summary>
 ${comparable.map(i=>btn('compareStory',icon('headphones',17)+'第 '+(i+1)+' 句 · '+esc(lines[i].text),'textBtn',book.id+':'+i)).join('')}</details>`:''}
 <details class="routeLog"><summary>七站完成记录</summary>${stations.map(([name],i)=>{
  const events=plan.log.filter(l=>l.k===i);
  return `<div><span>${i+1} · ${name}</span><b>${events.length?events.at(-1).day.slice(5).replace('-','/')+' 完成':'待练习'}</b></div>`;
 }).join('')}</details>
 <div class="actions">${count?btn('hearBook',icon('headphones',19)+'听已录 '+count+' 句','primary',book.id):''}${btn('resumeStory','打开绘本','outline',book.id)}</div>`,'planReport');
}
function home(){
 const activeBook=selectedBook(state),hasPlan=activeBook&&keywords(activeBook).length;
 if(hasPlan&&!forceWords)return routeHome(activeBook);

 const l=lesson(),r=currentRun(),n=earned(r),progress=r?.counts.some(Boolean),all=n===3;
 const {title,series,long}=courseHeading(l);
 const next=r&&!all?r.counts.findIndex(c=>c<l.words.length):0;
 return `<section class="hero">
  <div class="horizon wrap">
   <div class="copy">
    <div class="tagline"><span class="pennant">${icon('flag',17,true)} 今日任务</span>${series}<span class="timing">${icon('clock-3',17)} 约 ${Math.max(1,Math.ceil(l.words.length*.75))} 分钟</span></div>
    <h1 class="${long?'long':''}">${title}</h1>
    ${wordTiles(l)}
    <div class="heroBtns">${btn('start',icon(all?'rotate-ccw':'play',23,!all)+(all?'再玩一次':progress?'继续闯关':'开始闯关'),'sun')}
    ${!activeBook&&!state.lessons.length&&!state.runs.length?btn('camp',icon('tent-tree',19)+'试读绘本','quiet'):hasPlan?btn('mode',icon('route',19)+'绘本计划','quiet','plan'):btn('nav',icon('shuffle',18)+'换一课','quiet','books')}</div>
   </div>
  </div>
  <div aria-hidden="true" class="bookScene">${art('book')}</div>
  <svg class="ridge" aria-hidden="true" viewBox="0 0 1440 50" preserveAspectRatio="none"><path fill="#fffdf4" d="M0 15Q90 42 226 27T480 26T775 28T1090 25T1310 24T1440 14V51H0Z"/></svg>
 </section>
 <div class="wrap dashboard">
  <section class="trail">
   <div class="sectionTitle"><h2>${art('sticker6')}闯关路线</h2><span class="progress" aria-label="已完成 ${n} 关"><i>${stars(n)}</i>${n} / 3 关</span></div>
   <div class="stagegrid">
    <svg class="footpath" aria-hidden="true" viewBox="0 0 900 128" preserveAspectRatio="none">
     <path id="trailDashes" d="M135 82 C238 156 321 0 450 48 S657 126 769 82"/>
     <use href="#trailDashes"/><path class="ahead" d="M291 58l14 1-6 13 M593 81l11 9-14 4"/>
    </svg>
    ${stages.map((s,i)=>{
     const count=r?.counts[i]||0,won=count===l.words.length;
     const note=count&&!won?'已完成 '+count+' / '+l.words.length+' 个词':s.sub;
     return `<button class="stage stage${i} ${won?'won':i===next?'upNext':''}" ${action('stage',i)}>
      <span class="island">${art(s.art)}<span class="stageNo" aria-label="${won?'已完成':'第 '+(i+1)+' 关'}">${won?icon('check',21):i+1}</span></span>
      <strong>${s.title}</strong><span class="stageSub">${note}</span></button>`;
    }).join('')}
   </div>
  </section>
  ${checkin()}
  ${readingCard()}
 </div>`;
}
function checkin(){
 const dates=week(),done=days(),today=done.includes(dateKey()),count=dates.filter(k=>done.includes(k)).length;
 const badge=(done.length+8)%9;
 return `<section class="weekSection">
  <div class="bindings" aria-hidden="true"><i></i><i></i></div>
  <div class="sectionTitle"><h2>${icon('calendar-check',24)}本周打卡</h2><span class="weekCount">已打卡 <b>${count}</b> 天</span></div>
  <div class="weekDays">${dates.map((d,i)=>`<span class="${d===dateKey()?'today':''} ${done.includes(d)?'yes':''}" aria-label="${d} ${done.includes(d)?'已打卡':'未打卡'}"><small>${'一二三四五六日'[i]}</small><i>${done.includes(d)?icon('star',20,true):d===dateKey()?'今':+d.slice(-2)}</i></span>`).join('')}</div>
  <button class="prize" ${action('nav','archive')}><span class="prizeArt">${today?art('sticker'+badge):art('chest')}</span>
   <span><strong>${today?'今天打卡成功！':'今日贴纸宝箱'}</strong><small>${today?'收获「'+stickers[badge]+'」':'完成今日任务，收集贴纸'}</small></span>
  </button>
  ${goalBanner(state)}
  ${btn('nav','查看成长档案'+icon('chevron-right',17),'textBtn archiveLink','archive')}
 </section>`;
}
function readingCard(){
 const book=selectedBook(state);
 if(!book)return `<button class="storyCard emptyBook" ${action('reader')}>${art('book','storyBuddy')}
   <span class="storyName"><strong>绘本跟读</strong><small>拍下书页，录下自己的故事</small></span>
   <span class="readLink">${icon('plus',19)}新建绘本</span></button>`;
 const total=db.bookLines(book).length,n=db.recordedCount(book);
 return `<button class="storyCard" ${action('resumeStory',book.id)}>
  <span class="miniCover"><img data-cover="${esc(book.pages[0].img)}" alt=""></span>
  <span class="storyName"><small>${icon('book-open-text',17)}绘本跟读</small><strong>${esc(book.title)}</strong>
   <span class="bookMeter"><i><i style="width:${100*n/total}%"></i></i>已录 ${n} / ${total} 句</span></span>
  <span class="readLink">${n===total?'打开绘本':n?'继续跟读':'开始跟读'}${icon('arrow-right',18)}</span>
 </button>`;
}
async function loadCover(img){
 if(!img)return;
 try{
  const file=await db.clip(img.dataset.cover);
  if(!file||!img.isConnected)return;
  const url=URL.createObjectURL(file);
  img.onload=img.onerror=()=>URL.revokeObjectURL(url);
  img.src=url;
 }catch{/* Keep the illustrated book spine if the local picture is unavailable. */}
}
function books(){
 return `${library(state)}<div class="heading"><h2>单词闯关</h2>${btn('create',icon('plus')+'添加课程','primary')}</div>
 <div class="bookgrid">${courses().map((l,i)=>{
  const r=currentRun(l);
  return `<section class="book"><div class="row spread"><span class="label">${l.builtIn?'内置课程':l.source==='photo'?'照片生成':l.source==='retry'?'来自成长档案':'自选单词'}</span>
  ${!l.builtIn?btn('deleteCourse',icon('trash-2',18),'round',l.id,'删除课程'):art('sticker'+(i%9))}</div>
  <h2>${esc(l.title)}</h2><div class="chips">${l.words.map(w=>btn('hear',w,'wordchip',w,'听 '+w)).join('')}</div>
  <div class="row spread bottom">${btn('choose',(lesson().id===l.id?'当前课':'选这课')+icon('arrow-right',17),lesson().id===l.id?'primary':'soft',l.id)}
   <small>${r?'今天完成 '+earned(r)+' / 3 关':l.words.length+' 个单词'}</small></div></section>`
 }).join('')}</div>`;
}

/* Photo / keyboard lesson editor */
function create(){
 stop();editor={words:[],others:[],source:'manual',title:'',status:'',pic:'',busy:false};
 editorView();
}
function editorView(){
 const e=editor,w=e.words,has=!!(w.length||e.pic||e.status),count=plan(e).length,auto=count>1?'自动命名':focus(w);
 const camera=`<input type="file" id="snap" accept="image/*" capture="environment" hidden>
 <input type="file" id="upload" multiple accept="image/*" hidden>
 <div class="uploads">
 ${btn('camera',icon('camera',25)+'拍课本','primary')}
 ${btn('photo',icon('image-up',23)+'选择照片')}
 </div>`;
 const more=e.others.length?`<details class="more"><summary>还有 ${e.others.length} 个候选词，点开补选</summary><div class="chips">${e.others.map(x=>btn('add',x+icon('plus',15),'wordchip',x)).join('')}</div></details>`:'';
 showModal('拍照建课',`
 ${!has?`<button class="storyEntry" data-do="reader">${art('book')}<span><strong>拍绘本，生成七天计划</strong><small>保留原图，逐句听读、录音</small></span>${icon('chevron-right',21)}</button>
 ${btn('camp',icon('tent-tree',18)+'试读示例绘本 A Day at Camp'+icon('chevron-right',16),'samplebtn')}
 <div class="wordEntry"><h3>拍单词表，生成闯关练习</h3><p>可以多选，识别后不保存词表照片。</p></div>
 ${camera}${btn('sample',icon('file-text',18)+'用示例课本试试识别'+icon('chevron-right',16),'samplebtn')}`:
 `<div class="scanRow">${e.pic?`<button class="thumb" ${action('zoom')} aria-label="放大或收起照片"><img src="${e.pic}" alt="课本照片预览">${e.busy?'':'<small>点图放大</small>'}</button>`:art('book')}
 <div><strong>${esc(e.status||'用这些单词生成练习')}</strong>
 ${e.busy?'<progress max="100" id="scanbar" value="8"></progress>':btn('create','重新选择照片','textBtn')}</div></div>`}
 ${e.busy?'':`<div class="editBlock"><div class="spread row"><b>${has?'核对单词':'也可以直接输入'}</b><small>${w.length} 个词${count>1?' · 自动分 '+count+' 课':''}</small></div>
 ${e.tip?`<p class="note">${esc(e.tip)}</p>`:''}
 ${e.review?.some(x=>w.includes(x))?'<p class="caution">请核对橙色的词，照片里有些模糊。</p>':''}
 ${w.length?`<div class="chips">${w.map(x=>`<span class="wordchip pair${e.review?.includes(x)?' check':''}">${btn('hear',icon('volume-2',15)+x,'inside',x,'听 '+x)}${btn('remove',icon('x',15),'inside',x,'移除 '+x)}</span>`).join('')}</div>`:''}
 <div class="field"><input id="words" inputmode="text" lang="en" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="例如 cat hat map bag" aria-label="输入英文单词"><button ${action('typed')}>${icon('plus',18)}添加</button></div>
 ${more}${w.length?`<label class="name">课程名<input id="title" maxlength="16" placeholder="${auto}" value="${esc(e.title)}"></label><p class="note">${w.filter(simple).length===w.length?'可逐音听读，再合成整词。':'支持整词示范和拼写。部分词还可以听拼读或重点音。'}</p>`:''}
 </div>${btn('generate',(count>1?'生成 '+count+' 节三关练习':'生成三关练习')+icon('arrow-right'),'primary full')}`}`,'editor');
}
function retainTitle(){if($('#title'))editor.title=$('#title').value.trim()}
function typed(){
 const list=tokens($('#words').value);
 if(!list.length){notify('请输入 2 到 12 个字母的英文单词，用空格隔开。');return false}
 const all=[...new Set([...editor.words,...list])];
 if(all.length>64){notify('一次最多 64 个词，可以分批添加。');return false}
 editor.words=all;editor.others=editor.others.filter(w=>!all.includes(w));return true;
}
async function scanFile(input){
 if(!input||!editor)return;
 const files=Array.isArray(input)?input:[input],e=editor,pages=[];
 if(!files.length)return;
 if(files.length>12){editorView();return notify('一次最多选 12 张照片，请分批导入。')}
 e.busy=true;e.source='photo';
 let gridPic='',guidePic='',failed=0;
 for(const [i,file] of files.entries()){
  if(editor!==e)return;
  e.status=(files.length>1?'第 '+(i+1)+' / '+files.length+' 张 · ':'')+'正在识别英文…';editorView();
  try{
   const canvas=await prepare(file);
   if(editor!==e)return;
   e.pic=canvas.toDataURL('image/jpeg',.65);editorView();
   const result=await recognize(canvas,p=>{if(editor===e&&$('#scanbar'))$('#scanbar').value=p});
   if(editor!==e)return;
   if(result.kind==='grid'&&!gridPic)gridPic=e.pic;
   if(result.kind==='guide'&&!guidePic)guidePic=e.pic;
   pages.push(result);
  }catch(err){
   if(editor!==e)return;
   failed++;
   e.status=err.message?.match(/[一-龥]/)?err.message:'识别失败了，请重拍或输入单词。';
  }
 }
 if(editor!==e)return;
 if(pages.length)Object.assign(e,collect(pages));
 if(failed&&files.length>1)e.tip=(e.tip||'')+failed+' 张处理失败，请单独重试。';
 e.pic=gridPic||guidePic||e.pic;
 e.busy=false;editorView();modal.scrollTop=0;
}
async function camera(){
 if(navigator.maxTouchPoints>0 || !navigator.mediaDevices){$('#snap').click();return}
 const e=editor;
 try{
  const s=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}}});
  if(e!==editor){s.getTracks().forEach(t=>t.stop());return}
  stream=s;showModal('拍下英文单词',`<video autoplay muted playsinline></video><div class="actions">${btn('backEditor','返回')}${btn('shutter',icon('camera')+'拍照识别','primary')}</div>`);
  $('video').srcObject=s;
 }catch{notify('摄像头不可用，请选择已拍好的照片。')}
}
async function makeLesson(){
 retainTitle();
 if($('#words').value.trim()&&!typed())return;
 const {words}=editor;
 if(!words.length)return notify('请先拍一张课本，或输入单词。');
 const added=plan(editor).map(l=>({...l,id:uid()}));
 if(await commit({lessons:[...added,...state.lessons],current:added[0].id})){
  setMode(true);navigate();notify(added.length>1?'已生成 '+added.length+' 节课，点「换一课」查看。':'新课已就绪，点「开始闯关」就能玩。');
 }
}

/* A day is counted only once, even if several courses are finished. */
function start(stage=-1){
 $('#notice').classList.remove('show');window.scrollTo(0,0);
 const l=lesson(),r=currentRun(l);
 const fresh=!r||complete(r);
 const run=fresh?{id:uid(),course:l.id,title:l.title,words:l.words,day:dateKey(),time:Date.now(),counts:[0,0,0],missed:[],self:0}:structuredClone(r);
 if(stage<0)stage=run.counts.findIndex(c=>c<run.words.length);
 if(run.counts[stage]===run.words.length){notify('这关已集星，先完成其他两关吧。');return}
 game={run,stage};question(true);
}
function question(intro=false){
 $('#party').replaceChildren();
 window.scrollTo(0,0);
 const {run:r,stage:i}=game,w=r.words[r.counts[i]],bits=units(w);
 const tiles=shuffle(bits);
 if(tiles.join('')===w)tiles.push(tiles.shift());
 game={run:r,stage:i,w,bits,tiles,used:[],opts:options(w,r.words),wrong:-1,retries:0,draft:null,feedback:''};
 gameView();
 const title=intro?cue(['listen','build','speak'][i]):null;
 play([title,pronounce(w)],$('.sayWord'));
}
function shell(body){
 const {run:r,stage:i}=game;
 return `<div class="playWrap theme${i}"><header class="gameNav">
 ${btn('leave',icon('x',25),'round','','退出练习')}
 <div class="track">${stages.map((stage,k)=>`<span class="${k===i?'on':''} ${r.counts[k]===r.words.length?'passed':''}">${art(stage.art)}<i>${stage.title}</i></span>`).join('')}</div>
 ${btn('voice',icon(state.guide?'volume-2':'volume-x',22),'round','','切换中文引导音')}</header>
 <main class="playCard">${body}</main></div>`;
}
function gameView(){
 const g=game,{run:r,stage:i,w}=g,s=stages[i],n=r.counts[i],len=r.words.length;
 const mark=g.feedback==='yes';
 let body='';
 const hear=btn('hear',icon('volume-2',29)+'再听一次','sayWord',w);
 if(i===0)body=`<div class="playCenter">${art(s.art,'buddy')}${hear}</div><div class="answers ${g.opts.some(x=>x.length>5)?'longWords':''}">${g.opts.map((word,k)=>btn('answer',word,'answer'+(g.wrong===k?' oops':'')+((mark||g.retries>=2)&&word===w?' matched':''),k)).join('')}</div>`;
 if(i===1){
  const {bits,used,tiles}=g;
  body=`<div class="playCenter compact">${art(s.art,'buddy')}<div>${hear}${blendable(w)||hasLongA(w)?btn('split',icon('audio-lines',20)+(blendable(w)?'慢慢拼读':'听重点音'),'outline'):''}</div></div>
  <div class="slots" style="--len:${bits.length}">${bits.map((b,k)=>`<span class="slot ${k<used.length?'placed':''} ${isTarget(w,b)&&k<used.length?'keySound':''} ${k===used.length?'now':''}">${k<used.length||g.hint||k===used.length&&g.retries>=2?b:''}</span>`).join('')}</div>
  <div class="tiles">${tiles.map((b,k)=>btn('tile',b,'tile '+(isTarget(w,b)?'keyTile ':'')+(used.includes(k)?'used':g.wrong===k?'oops':g.retries>=2&&bits[used.length]===b?'matched':''),k)).join('')}</div>`;
 }
 if(i===2)body=speaking(g);
 app.innerHTML=shell(`
  <div class="level"><b>第 ${i+1} 关 · ${s.title}</b><div>${r.words.map((_,k)=>`<i class="${k<n?'past':k===n?'present':''}"></i>`).join('')}</div><span>${n+1} / ${len}</span></div>
  <h1>${s.ask}</h1>${body}
  ${i<2?`<div class="feedback" role="status">${mark?`<b>${icon('circle-check',21)}${i?'拼对啦！':'找对啦！'}</b>${btn('next',(n===len-1?'收下星星':'下一个')+icon('arrow-right'),'primary')}`:g.feedback?`<span>${esc(g.feedback)}</span>${i===1&&!g.hint?btn('hint','提示','textBtn'):''}`:i===1?btn('hint',icon('lightbulb',19)+'给我提示','textBtn'):''}</div>`:''}`);
 if(mark)celebrate();
}
function wordCoach(auto=false){
 const g=game;
 coach({text:g.w,file:g.draft,guide:state.guide,auto,onChange:gameView,onUse:async file=>{
  if(game!==g)return;
  g.draft=file;await advance('keep');
 }});
}
function speaking(g){
 const w=g.w;
 const controls=`<div class="listenRow">${btn('wordCoach',icon('audio-lines',18)+(coachOn()?'陪读已开':'AI 陪读'),'coachTag')}${btn('hear',icon('volume-2',22)+'听示范','sayWord',w)}${blendable(w)||hasLongA(w)?btn('split',icon('audio-lines',19)+(blendable(w)?'听拼读':'听重点音'),'outline'):''}</div>`;
 const recordBtn=btn('record',icon('mic',29)+'点我录音','recBtn');
 let buttons;
 if(g.draft)buttons=`<div class="recOptions">${btn('mine',icon('play',17,true)+'听我的','soft')}${btn('record',icon('rotate-ccw',18)+'重录','outline')}${btn('keep','保存并继续'+icon('arrow-right',19),'primary')}</div>`;
 else if(g.selfMode)buttons=`<div class="recOptions">${btn('unself','返回录音','outline')}${btn('spoken',icon('check',20)+'我读好了','primary')}</div>`;
 else buttons=recordBtn+btn('self','不录音，自己读','textBtn');
 return `<div class="speaker">${art('mic','buddy')}<div><strong class="bigWord" style="--letters:${w.length}">${units(w).map(b=>`<span class="${isTarget(w,b)?'keySound':''}">${b}</span>`).join('')}</strong>${controls}</div></div>
 <div class="recordPanel">${buttons}</div><div class="note recHelp" role="status">${esc(g.error||(g.draft?'录好了！保存后可在成长档案里回听。':g.selfMode?'这次只跟读，不会产生录音。':'只保存在这台设备上，每个单词最多录 10 秒。'))}</div>`;
}
function beginMic(){
 const g=game;
 $('.recordPanel').innerHTML=`<span>等待麦克风…</span>${btn('cancelMic','取消','outline')}`;
 $('.recHelp').textContent='请在浏览器里允许使用麦克风。';
 record(seconds=>{
   if(game!==g)return;
   if(!$('.stopBtn')){
    $('.recordPanel').innerHTML=btn('stopMic',icon('square',20,true)+'停止录音 <span id="timer">0s</span>','recBtn stopBtn');
    $('.recHelp').textContent='正在录音，大声读出来吧！';
   }
   $('#timer').textContent=Math.floor(seconds)+'s';
 },draft=>{if(game===g){g.error='';g.draft=draft;gameView();if(coachOn()&&!document.hidden)wordCoach(true);else play([cue('replay')])}},
 err=>{if(game===g){g.error=err;gameView();if(err.includes('小'))play([cue('quiet')])}});
}
function attempt(k){
 const g=game;
 if(g.feedback==='yes'||g.used.includes(k))return;
 const ok=g.stage===0?g.opts[k]===g.w:g.tiles[k]===g.bits[g.used.length];
 if(!ok){
  if(!g.run.missed.includes(g.w))g.run.missed.push(g.w);
  g.wrong=k;g.retries++;
  g.feedback=g.retries>=2?'试试亮起来的那一个！':g.stage?'换块积木试一试':'再听一次，慢慢来';
  gameView();play([cue(g.retries>=2?'miss':g.stage?'again':'try'),pronounce(g.w)]);return;
 }
 g.wrong=-1;g.retries=0;
 if(g.stage===1){
  g.used.push(k);
  if(g.used.length<g.bits.length){
    g.feedback='';gameView();
    play([unitSound(g.w,g.tiles[k])]);return;
  }
 }
 g.feedback='yes';gameView();
 play(g.stage?[...blend(g.w,highlight),cue('great')]:[cue('ok'),pronounce(g.w)]);
}
function highlight(index){
 document.querySelectorAll('.slot,.bigWord span').forEach((el,i)=>el.classList.toggle('highlight',i===index));
}
async function advance(mode){
 const g=game,i=g.stage,r=structuredClone(g.run),draft=mode==='keep'?g.draft:null;
 if(i<2&&g.feedback!=='yes'||mode==='keep'&&!draft)return;
 stop();
 r.counts[i]++;
 if(mode==='spoken')r.self++;
 const adds=[],recordings=[...state.recordings],already=days().includes(r.day);
 if(draft){
  const id=uid(),{blob,duration,ext}=draft;
  adds.push([id,blob]);
  recordings.unshift({id,run:r.id,day:r.day,time:Date.now(),word:g.w,duration,ext,coaching:draft.coaching});
 }
 const runs=[r,...state.runs.filter(x=>x.id!==r.id)];
 const starIds=r.counts[i]===r.words.length?[...new Set([...state.starIds,'level:'+r.id+':'+i])]:state.starIds;
 if(!await commit({recordings,runs,starIds},adds))return;
 g.run=r;
 if(r.counts[i]<r.words.length){question();return}
 const all=complete(r),newPrize=all&&!already;
 const badge=(days().indexOf(r.day)+9)%9;
 g.result=true;g.draft=null;window.scrollTo(0,0);
 app.innerHTML=shell(`<div class="result">
  ${art(all?'sticker'+badge:'chest')}<div class="winStars">${stars(earned(r))}</div>
  <h1>${newPrize?'打卡成功！':all?'又闯过了三关！':stages[i].title+'，过关！'}</h1>
  <div class="rewardLine">★ +1 颗星 ${familyBadge(state)}</div>
  <p>${all?(newPrize?'收集到新贴纸「'+stickers[badge]+'」':'今天的贴纸已收入成长档案'):'拿到一颗星星，继续向宝箱出发吧！'}</p>
  ${all?`<p>${r.words.length} 个单词 · 已保存 ${recordings.filter(x=>x.run===r.id).length} 段录音</p>`:''}
  <div class="row center">${btn('nav','回到首页','soft','home')}${all?btn('nav','查看成长档案'+icon('arrow-right'),'primary','archive'):btn('start','继续闯关'+icon('arrow-right'),'primary')}</div></div>`);
 celebrate();play([cue(all?newPrize?'star':'win':'next')]);
}

/* Family archive */
function archive(){
 const all=days(),takes=state.recordings,stories=state.books||[],voices=stories.reduce((n,b)=>n+db.recordedCount(b),0);
 const records=state.runs.filter(r=>!filterWord||r.words.includes(filterWord));
 const words=[...new Set(state.runs.flatMap(r=>r.words))].sort();
 const sorted=records.slice().sort((a,b)=>b.time-a.time);
 return `<div class="heading"><h1>成长档案</h1><div class="actions">${btn('import',icon('upload',18)+'导入备份','outline')}${btn('export',icon('download',18)+'导出备份','primary')}</div>
 <input type="file" hidden id="restore" accept=".zip,application/zip"></div>
 ${vaultBanner(state)}
 ${stories.length?`<div class="bookReports"><strong>${icon('list-checks',20)} 家长报告</strong>${stories.map(b=>btn('report',esc(b.title)+icon('chevron-right',16),'outline',b.id)).join('')}</div>`:''}
 <section class="collection"><div class="sectionTitle"><h2>${icon('award',24)}我的森林贴纸</h2><small>累计打卡 <b>${all.length}</b> 天 · <b>${takes.length+voices}</b> 段录音</small></div>
 <div class="stickers">${stickers.map((name,k)=>{
   const num=Math.floor((all.length+8-k)/9);
   return `<span class="${num?'collected':''}">${art('sticker'+k)}<small>${num?name+(num>1?' ×'+num:''):'第 '+(k+1)+' 天'}</small></span>`
 }).join('')}</div></section>
 ${stories.length?`<div class="sectionTitle hist"><h2>${icon('book-open-text',24)}绘本录音</h2>${btn('nav','进入书架'+icon('chevron-right',16),'textBtn','reader')}</div>
 <div class="logs">${stories.map(b=>`<section class="log row spread"><div><h3>${esc(b.title)}</h3><small>${b.pages.length} 页 · 已录 ${db.recordedCount(b)} / ${db.bookLines(b).length} 句</small></div>${btn('openStory',icon('headphones',18)+'跟读与回听','soft',b.id)}</section>`).join('')}</div>`:''}
 <div class="sectionTitle hist"><h2>${icon('audio-lines',24)}单词复习足迹</h2>
 <select id="filter" aria-label="按单词筛选"><option value="">全部单词</option>${words.map(w=>`<option ${w===filterWord?'selected':''}>${w}</option>`).join('')}</select></div>
 <p class="note">录音只存于当前浏览器。换设备或清理网站数据前，请导出备份。ZIP 内含录音原件和已保存的绘本照片，请妥善保管。</p>
 
 ${!records.length&&(!stories.length||filterWord)?`<section class="empty">${art('mic')}<h3>第一段声音，等你来录</h3><p>完成三关就能收集一张森林贴纸。</p>${btn('nav','去闯关'+icon('arrow-right'),'primary','home')}</section>`:''}
 <div class="logs">${sorted.map(r=>{
  const clips=takes.filter(x=>x.run===r.id&&(!filterWord||x.word===filterWord)).reverse();
  return `<section class="log">
  <div class="row spread"><div><small>${dateLabel(r.day)} · ${timeLabel(r.time)}</small><h3>${esc(r.title)}</h3></div>
  <span class="label">${complete(r)?'已打卡':earned(r)+' / 3 关'}</span></div>
  <p>${r.words.join(' · ')}${r.self?'　自主跟读 '+r.self+' 次':''}</p>
  ${r.missed.length?`<div class="extraRow">多试了几次　${r.missed.map(w=>btn('hear',icon('volume-2',15)+w,'wordchip',w)).join('')}${btn('retryWords','再练一次'+icon('arrow-right',16),'textBtn',r.id)}</div>`:''}
  ${clips.length?clips.map(c=>`<div class="clip">
   <b>${c.word}</b>${btn('hear',icon('volume-2',18)+'示范','model',c.word)}
   ${btn('replay',icon('play',16,true)+'回听 <small>'+c.duration.toFixed(1)+'s</small>','playClip',c.id,'回听 '+c.word)}
   ${btn('wordAudio','导出','textBtn',c.id,'选择 '+c.word+' 录音格式')}
   ${btn('download',icon('download',19),'iconOnly',c.id,'下载 '+c.word+' 录音原件')}
   ${btn('deleteClip',icon('trash-2',18),'iconOnly',c.id,'删除 '+c.word+' 录音')}
  </div>`).join(''):`<small class="noTakes">${filterWord?'这个词还没有录音':'这一轮没有保存录音'}</small>`}
  </section>`
 }).join('')}</div>`;
}
async function inspect(file){
 if(!file)return;
 pending=await db.inspectBackup(file);
 const d=pending.data;
 confirmBox('合并成长档案',`备份中有 ${d.books.length} 本绘本、${d.lessons.length} 节自建课、${d.runs.length} 次练习和 ${d.recordings.length+d.books.reduce((n,b)=>n+db.recordedCount(b),0)} 段录音。仅补充新记录，已有记录保持原样。`,'merge','','合并导入');
}
async function handle(a,v,b){
 if(writing)return;
 if(!['stopMic','cancelMic','leave','exit','close'].includes(a)&&recording())return;
 switch(a){
  case 'mode':setMode(v==='words');navigate();break;
  case 'camp':goTo('./reader.html?camp');break;
  case 'trip':goStation(selectedBook(state),+v);break;
  case 'report':stop();report(state.books.find(x=>x.id===v));break;
  case 'revisit':goStation(state.books.find(x=>x.id===v),7);break;
  case 'compareStory':{
   const [id,index]=v.split(':');
   goTo('./reader.html?id='+encodeURIComponent(id)+'&compare='+Number(index));break;
  }
  case 'hearBook':goTo('./reader.html?id='+encodeURIComponent(v)+'&listen');break;
  case 'routeVoice':{
   const book=selectedBook(state),path=pathFor(state,book),k=nextStep(path);
   const task=stationData(book,path,k<0?6:k);
   if(b.classList.contains('sounding'))stop();
   else play([guide(task.guide),250,...(task.k===4?[]:task.words.flatMap(w=>[pronounce(w),250]))],b);
   break;
  }
  case 'wordCoach':wordCoach();break;
  case 'cloud':stop();vaultPanel(()=>state,next=>{state=next;draw()});break;
  case 'coach':coach({guide:state.guide,onChange:draw});break;
  case 'feature':{
   stop();chooseStory(v);draw();
   const selected=$('.storyRow button[aria-pressed=true]');
   selected?.focus({preventScroll:true});
   break;
  }
  case 'snippet':await snippet(v,b);break;
  case 'story':stop();goTo('./reader.html?story='+v);break;
  case 'fun':challenge(v,async()=>{
   const key='fun:'+v+':'+dateKey();
   if(state.starIds.includes(key))return false;
   if(!await commit({starIds:[...state.starIds,key]}))throw Error('没有保存成功，请再点一次完成挑战。');
   draw();celebrate();return true;
  });break;
  case 'studio':studio(state.guide,async on=>{
   if(on!==state.guide&&!await commit({guide:on}))throw Error('保存失败，请再试一次。');
   draw();
  });break;
  case 'nav':if(v==='reader')goTo('./reader.html');else navigate(v);break;
  case 'reader':goTo('./reader.html?add');break;
  case 'close':close();break;
  case 'voice':
    stop();
    if(await commit({guide:!state.guide})){
     b.innerHTML=icon(state.guide?'volume-2':'volume-x',22);
     b.title='中文引导音已'+(state.guide?'开启':'关闭');b.setAttribute('aria-label',b.title);notify(b.title);
     if(state.guide)play([guide('hello')]);
    }break;
  case 'hear':play([pronounce(v)],b);break;
  case 'preview':if(b.classList.contains('sounding'))stop();else play(lesson().words.flatMap(w=>[pronounce(w),250]),b);break;
  case 'choose':if(await commit({current:v})){setMode(true);navigate()}break;
  case 'deleteCourse':confirmBox('删除这节课？','课程将从列表移除，已经保存的打卡和录音仍可回看。','removeCourse',v,'删除课程',true);break;
  case 'removeCourse':
    if(await commit({lessons:state.lessons.filter(l=>l.id!==v),current:state.current===v?defaults[0].id:state.current})){close();draw()}
    break;
  case 'create':case 'backEditor':stopCamera();create();break;
  case 'sample':{
    const e=editor,file=await fetch('art/worksheet.jpg').then(r=>r.blob());
    if(e===editor)await scanFile(file);break;
  }
  case 'camera':await camera();break;
  case 'shutter':{
   const video=$('video');
   if(!video.videoWidth)return;
   const can=document.createElement('canvas');can.width=video.videoWidth;can.height=video.videoHeight;
   can.getContext('2d').drawImage(video,0,0);stopCamera();
   can.toBlob(blob=>scanFile(blob),'image/jpeg',.95);break;
  }
  case 'zoom':
    b.parentElement.classList.toggle('zoomed');
    if(b.lastElementChild?.tagName==='SMALL')b.lastElementChild.textContent=b.parentElement.classList.contains('zoomed')?'点图收起':'点图放大';
    break;
  case 'photo':$('#upload').click();break;
  case 'typed':retainTitle();if(typed()){editorView();$('#words').focus()}break;
  case 'add':case 'remove':{
    retainTitle();
    if(a==='add'&&editor.words.length>=64)return notify('先移除一个词，再补选吧。');
    const text=$('#words').value;
    const [src,dest]=a==='remove'?[editor.words,editor.others]:[editor.others,editor.words];
    if(src.includes(v)){src.splice(src.indexOf(v),1);dest.push(v)}
    editorView();$('#words').value=text;break;
  }
  case 'generate':await makeLesson();break;
  case 'start':start();break;
  case 'stage':start(+v);break;
  case 'answer':case 'tile':attempt(+v);break;
  case 'split':play(blend(game.w,highlight),b);break;
  case 'hint':game.hint=true;gameView();play(blend(game.w,highlight));break;
  case 'next':case 'spoken':case 'keep':await advance(a);break;
  case 'record':beginMic();break;
  case 'cancelMic':endRecording(true);gameView();break;
  case 'stopMic':endRecording();b.disabled=true;b.textContent='正在整理录音…';break;
  case 'mine':play([game.draft.blob],b);break;
  case 'self':case 'unself':game.selfMode=a==='self';game.error='';gameView();if(game.selfMode)play([cue('self'),pronounce(game.w)]);break;
  case 'leave':
    if(game.draft||recording()){
     confirmBox('离开这关？','这段还没保存的录音会丢失，之前保存的录音和进度都在。','exit','','离开',true);
    }else navigate();
    break;
  case 'exit':navigate();break;
  case 'retryWords':{
    const words=state.runs.find(r=>r.id===v)?.missed;
    if(!words?.length)return;
    let l=state.lessons.find(x=>x.source==='retry'&&x.words.join()===words.join());
    const lessons=[...state.lessons];
    if(!l){
      l={id:uid(),source:'retry',title:'再练一练',words:[...words]};lessons.unshift(l);
    }
    if(await commit({lessons,current:l.id})){navigate();start()}
    break;
  }
  case 'filter':filterWord=v;draw();break;
  case 'resumeStory':goTo('./reader.html?id='+encodeURIComponent(v)+'&resume');break;
  case 'openStory':goTo('./reader.html?id='+encodeURIComponent(v));break;
  case 'import':$('#restore').click();break;
  case 'merge':{
    writing=true;try{state=await db.merge(state,pending);close();draw();notify('备份已合并')}finally{writing=false}
    break;
  }
  case 'export':
    if(!state.runs.length&&!state.lessons.length&&!state.books?.length)return notify('有了课程或练习记录后就可以备份。');
    b.disabled=true;try{await db.backup(state);notify('备份已生成，请保存 ZIP 文件。')}finally{b.disabled=false}
    break;
  case 'wordAudio':{
    stop();const c=state.recordings.find(c=>c.id===v);
    if(c)exportAudio(c.word,[{label:c.day+' · '+timeLabel(c.time)+' 的录音',takes:[c],suffix:c.day+'_'+c.id.slice(0,8)}]);
    break;
  }
  case 'replay':case 'download':{
    if(a==='replay'&&b.classList.contains('sounding')){stop();break}
    const blob=await db.clip(v),rec=state.recordings.find(c=>c.id===v);
    if(!blob||!rec)return notify('未找到这段录音。');
    if(a==='download')db.download(blob,db.fileName(rec));else play([blob],b);
    break;
  }
  case 'deleteClip':confirmBox('删除这段录音？','删除后无法回听。已获得的星星和贴纸将保留。','removeClip',v,'删除录音',true);break;
  case 'removeClip':if(await commit({recordings:state.recordings.filter(c=>c.id!==v)},[],[v])){close();draw();notify('录音已删除')}break;
 }
}
function error(e){console.error(e);notify(e.message||'没有操作成功，请再试一次。')}
document.addEventListener('click',e=>{
 const b=e.target.closest('button[data-do]');if(!b||b.disabled)return;
 unlock();
 const perform=()=>handle(b.dataset.do,b.dataset.v,b).catch(error);
 if(recording()&&b.dataset.do==='leave'){notify('请先停止录音。');return}
 if(protect(b.dataset.do,perform))return;
 perform();
});
document.addEventListener('change',e=>{
 const {id,files,value}=e.target;
 if(id==='filter')handle('filter',value);
 if(id==='upload'||id==='snap')scanFile([...files]);
 if(id==='restore'){inspect(files[0]).catch(error);e.target.value=''}
});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing&&e.target.id==='words')handle('typed')});
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){
  stop();if(recording()){endRecording(true);if(game){game.error='录音已暂停，请再试一次。';gameView()}}
  if(stream){stopCamera();if(editor)editorView()}
 }else if(!game&&!modal.open&&state){
  const previous=state;
  db.latest().then(fresh=>{
   if(!game&&!modal.open&&!writing&&state===previous){
    if(fresh&&fresh.rev>state.rev)state=fresh;
    draw();
   }
  }).catch(error);
 }
});
window.addEventListener('pageshow',e=>{if(e.persisted&&!game&&!modal.open)location.reload()});
window.addEventListener('pagehide',()=>{stop();endRecording(true);stopCamera()});
async function boot(){
 try{
  state=await db.openStore();
  initFamily(()=>state,async family=>{state=await db.save({...state,family})},()=>{
   if(!game)draw();
   else if($('.result .coin'))$('.result .coin').outerHTML=familyBadge(state);
  });
  draw();
  startAuto();
  if(pageArgs.has('coach')&&!$('dialog.rewards[open]'))coach({guide:state.guide,onChange:draw});
 }
 catch(e){console.error(e);app.innerHTML='<p class="empty">无法打开本机档案。请使用普通浏览窗口并允许网站保存数据，然后刷新。</p>'}
 if('serviceWorker'in navigator&&location.protocol!=='file:'&&!location.search.includes('test')){
  navigator.serviceWorker.register('./sw.js').catch(e=>console.warn('离线缓存未启用',e));
 }
}
boot();

