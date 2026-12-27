import {icons} from './icons.js';
import {units,hasLongA} from './lessons.js';
import {tokenize} from './phonetics.js';
import {play,stop,record,recording,endRecording,pronounce,unlock,example} from './sound.js';
import {listenFor,release} from './coach-engine.js';
const key='yige.coach.enabled.1';
export const enabled=()=>{try{return localStorage.getItem(key)==='yes'}catch{return false}};
const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const icon=(name,d=19)=>`<svg width="${d}" height="${d}" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]||''}</svg>`;
const btn=(act,label,cls='soft',i)=>`<button type="button" data-coach="${act}" class="${cls}">${i?icon(i):''}${label}</button>`;
const demoAudio=name=>'coach/train'+name+'.mp3';
const groups={EY:['ai','ay','ey','a'],IY:['ee','ea','ie','y','e'],AY:['igh','i','y'],OW:['oa','ow','o'],UW:['oo','ue'],AE:['a'],AA:['o','a'],EH:['e','ea'],IH:['i','y'],SH:['sh'],CH:['ch','tch'],TH:['th'],DH:['th'],NG:['ng'],AW:['ou','ow'],OY:['oy','oi'],F:['ph','f'],K:['ck','k','c'],JH:['j','g']};
const vowelGuide={EY:'从「诶」的口形开始，轻轻往上滑，不要分成两拍。',IY:'嘴角向两边拉，声音稍微拉长。',AE:'嘴巴张大一点，舌头放低。',TH:'舌尖轻放在上下牙之间，轻轻吹气。',SH:'嘴唇稍微收圆，轻轻送气。',IH:'放松嘴角，发一个短短的音。'};
export function focusOf(result){
 const {word,phone,place}=result;
 if(!word)return null;
 const letters=groups[phone]||[phone?.toLowerCase()];
 const w=word.toLowerCase();
 let bit=letters.find(s=>s&&w.includes(s));
 if(result.missed)bit=units(w).find(b=>b.length>1);
 if(!bit)return null;
 const at=place===0&&w.startsWith(bit)?0:w.lastIndexOf(bit);
 return {bit,at};
}
function phrase(s,spot){
 let i=0;
 return s.replaceAll('’',"'").split(/([a-z]+(?:'[a-z]+)*)/gi).map((x,k)=>k%2&&i++===spot?`<mark>${escape(x)}</mark>`:escape(x)).join('');
}
const titleOf=(r,good)=>good?'这次读得很清楚！':r.kind==='clear'?'读得真清楚！':r.kind==='unsupported'?'这句话，先跟着听':'我还没听清';
export function coach({text='',audio,file,guide=true,onUse,onChange,auto=false,trial=false}={}){
 if(recording()||document.querySelector('dialog.coach[open]'))return;
 stop();
 const d=document.createElement('dialog');d.className='coach';d.setAttribute('aria-label','AI 陪读老师');
 document.body.append(d);
 const get=s=>d.querySelector(s);
 let original=file,latest=file,token=0,focus,attempt=0,round=0,practiceDone=false,activeMic=false,changed=false,single=tokenize(text).length===1;
 const cue=n=>guide?'coach/'+n+'.mp3':null;
 const model=()=>single?pronounce(text.toLowerCase()):audio;
 const render=(body,tier=-1)=>{
  d.innerHTML=`<header><h2>${icon('audio-lines',23)} AI 陪读老师</h2>${btn('close','×','round')}</header>
   <section>${tier>=0?`<div class="coachSteps">${(single?['听一听','读单词']:['听一听','读单词','读整句']).map((s,i)=>`<span class="${tier>=i?'lit':''}">${i+1}　${s}</span>`).join('')}</div>`:''}
   ${trial?'<small class="practiceLabel">合成录音体验 · 不计星星，不写入档案</small>':''}
   <div class="coachBody">${body}</div><p class="coachMsg" role="status"></p></section>`;
  get('header button').setAttribute('aria-label','关闭陪读');
  if(!d.open)d.showModal();
  d.scrollTop=0;
 };
 function say(s){const n=get('.coachMsg');if(n)n.textContent=s}
 const controls=(...items)=>`<div class="coachBtns">${items.join('')}</div>`;
 const sentence=(index)=>`<div lang="en" class="coachLine">${phrase(text,index)}</div>`;
 const art=name=>`<img class="coachPic" src="art/${name}.webp" alt="">`;
 const back=()=>btn('close',trial?'结束体验':'返回练习','textBtn');
 const save=()=>onUse&&!trial&&latest&&!latest.saved?btn('save',original!==latest?'保存新录音':'保存并继续','primary','check'):'';
 const listen=()=>btn('model',single?'听示范':'听整句','soft','volume-2');
 const hearMe=()=>latest?btn('mine','听我的','outline','play'):'';
 const hint=()=>focusOf(focus);
 const wordCard=()=>{
  const {word,phone}=focus,h=hint();
  const label=h?word.slice(0,h.at)+'<mark>'+h.bit+'</mark>'+word.slice(h.at+h.bit.length):word;
  const text=h?`留意${h.at===0?'开头':h.at+h.bit.length===word.length?'末尾':'中间'}的 <b>${h.bit}</b>。`:'先听一遍，再试着读出来。';
  return `<div class="coachWord" lang="en">${label}</div><p>${text}${h&&phone!=='EY'?vowelGuide[phone]||'':''}</p>`;
 };
 function settings(){
  render(`<div class="coachIntro">${art('phones')}<div><h3>${enabled()?'陪读已开启':'读完一句，练好一个词'}</h3>
   <p>先听发音，再练单词，最后连起来读。听不清会请你重听，不打分。</p></div></div>
   ${file?sentence():''}
   ${controls(file?btn('check','听听这段录音','primary','mic'):'',btn('toggle',enabled()?'关闭自动陪读':'开启自动陪读',file||enabled()?'outline':'primary','audio-lines'))}
   <small>识别在设备上完成。首次使用需加载约 135 MB，可在浏览器缓存。建议在无线网络下开启。适合英文单词和 12 秒内的短句。</small>
   ${btn('try','用 train 体验一次','textBtn','play')}`);
 }
 function pending(enable){
  render(`${art('phones')}<h3>${enable?'正在准备陪读老师':'我在仔细听…'}</h3>${enable?'':sentence()}<div class="coachPulse"><i></i><i></i><i></i><i></i><i></i></div>
   <small>${trial?'正在本机分析示例音频。':enable?'首次加载后，录音结束会自动开启陪读。':'声音只在设备上分析，可以随时返回。'}</small>`);
 }
 function practice(){
  const h=hint(),ai=h?.bit==='ai'&&hasLongA(focus.word);
  render(`<h3>${focus.missed?'这个词，一起读一遍':'读得很认真！再听听这个词'}</h3>
   ${single?'':sentence(focus.index)}${wordCard()}
   ${controls(btn('word','再听单词','soft','volume-2'),ai?btn('vowel','听 ai','outline'):'',btn('speakWord',trial?'播放单词练习':'我来读单词','readMic','mic'))}
   ${trial?back():controls(hearMe(),save())}`,0);
  play([cue(focus.missed?'missing':'try'),150,pronounce(focus.word),...(ai?[240,cue('focus'),'ey.mp3',220,pronounce(focus.word)]:[]),cue('word')],get('[data-coach=word]'));
 }
 function lineStep(){
  render(`<h3>再把整句连起来读</h3>${sentence(focus?.index)}
   ${controls(listen(),btn('speakLine',trial?'播放整句重读':'我来读整句','readMic','mic'))}
   ${trial?back():save()}`,2);
  play([cue('line'),200,model()],get('[data-coach=model]'));
 }
 function result(r){
  const good=r.kind==='clear',improved=good&&practiceDone;
  if(!trial&&latest&&!latest.saved)latest.coaching={kind:r.kind,word:focus?.word||'',improved};
  render(`${art(good?'sticker0':'phones')}<h3>${titleOf(r,improved)}</h3>${sentence(good?undefined:focus?.index)}
   <p>${improved?(trial?'听音、练词、重读都完成啦！':'你把重点词读进句子里啦。'):good?'听起来很连贯，继续加油！':r.kind==='unsupported'?'有不熟悉的词或数字，这次不做判断。':'再听听示范，靠近一点，慢慢读。'}</p>
   ${controls(listen(),hearMe())}${controls(trial?btn('close','完成体验','primary','check'):btn('speakLine','再读一遍','outline','mic'),save()||(!trial?back() :''))}`,improved?2:-1);
  if(!good)play([cue('unsure'),240,model()],get('[data-coach=model]'));
  else play([cue(improved?'finished':'nice')]);
 }
 async function check(take,isWord=false){
  stop();const id=++token;
  pending(false);
  const r=await listenFor(isWord?focus.word:text,take.blob,n=>{if(id===token)say('正在加载本机语音包 '+n+'%')});
  if(!d.open||id!==token)return;
  if(isWord){
   attempt++;
   if(r.kind!=='clear'&&attempt<=1){
    render(`<h3>我们再慢慢听一遍</h3>${wordCard()}
     ${controls(btn('word','听单词','soft','volume-2'),btn('speakWord','再读单词','readMic','mic'))}
     ${single?save():btn('resume','跟读整句','textBtn')}`,1);
    play([cue('once'),pronounce(focus.word)]);return;
   }
   practiceDone=true;
   if(single){latest=take;result(r)}else if(r.kind==='clear')lineStep();
   else{
    render(`<h3>一起读回整句吧</h3>${wordCard()}${controls(btn('word','听单词','soft','volume-2'),btn('resume','回到整句','primary'))}`,1);
    play([cue('together'),pronounce(focus.word)]);
   }
   return;
  }
  latest=take;
  if(r.kind==='practice'&&round++<2){
   focus=r;attempt=0;
   if(!take.saved&&!trial)take.coaching={kind:'practice',word:r.word,improved:false};
   practice();return;
  }
  result(r);
 }
 async function sample(name){
  const response=await fetch('audio/'+demoAudio(name));
  if(!response.ok)throw Error('示例声音还没准备好。');
  return {blob:await response.blob()};
 }
 function fail(e){
  if(!d.open)return;
  activeMic=false;
  render(`<h3>先休息一下吧</h3><p>${escape(e.message)}</p>${controls(back(),save())}`);
 }
 async function speak(isWord){
  stop();
  if(trial)return check(await sample(isWord?'Word':'Good'),isWord);
  const id=++token;
  activeMic=true;
  render(`<h3>轮到你啦</h3>${isWord?wordCard():sentence(focus?.index)}
   <div class="coachBtns">${btn('cancel','取消','outline')}${btn('stop','停止录音','readMic live','square')}</div>`,isWord?1:2);
  get('[data-coach=stop]').disabled=true;
  say('请允许使用麦克风。');
  record(sec=>{
   if(id!==token)return;
   get('[data-coach=stop]').disabled=false;say('正在听你读 · '+Math.floor(sec)+' 秒');
  },take=>{activeMic=false;if(id===token)check(take,isWord).catch(fail)},message=>{
   activeMic=false;
   if(id!==token)return;
   render(`<h3>没录下来</h3><p>${escape(message)}</p>${controls(btn(isWord?'speakWord':'speakLine','再试一次','soft','mic'),save(),back())}`);
  },isWord?8:30);
 }
 const cancel=()=>{token++;if(activeMic){endRecording(true);activeMic=false}stop()};
 d.onclose=()=>{cancel();d.remove();document.removeEventListener('visibilitychange',pause);if(changed)onChange?.()};
 const pause=()=>{if(document.hidden)d.close()};
 document.addEventListener('visibilitychange',pause);
 d.onclick=async e=>{
  const b=e.target.closest('button[data-coach]');if(!b||b.disabled)return;
  unlock();
  try{
   switch(b.dataset.coach){
    case 'close':d.close();break;
    case 'toggle':{
     if(enabled()){localStorage.removeItem(key);release();changed=true;d.close();break}
     const id=++token;pending(true);
     await listenFor('',null,n=>{if(token===id)say('已加载 '+n+'%')});
     if(token===id&&d.open){localStorage.setItem(key,'yes');changed=true;settings();say('准备好啦，返回后就可以录音。')}
     break;
    }
    case 'try':{
     stop();trial=true;single=false;focus=null;round=0;
     text='This train is red.';audio=example(text,demoAudio('Model'),true);
     latest=await sample('Try');if(!d.open)return;
     render(`<h3>听听这句里的 train</h3>${sentence(1)}<p>先听模拟跟读，再让陪读老师听听中间的音。</p>
      ${controls(btn('mine','听模拟跟读','soft','play'),btn('check','开始分析','primary','audio-lines'))}<small>在设备上运行识别，首次加载约 135 MB。</small>`);
     play([latest.blob],get('[data-coach=mine]'));break;
    }
    case 'model':play([model()],b);break;
    case 'mine':play([latest.blob],b);break;
    case 'word':play([pronounce(focus.word)],b);break;
    case 'vowel':play(['ey.mp3',240,pronounce(focus.word)],b);break;
    case 'check':await check(latest);break;
    case 'speakWord':await speak(true);break;
    case 'speakLine':await speak(false);break;
    case 'resume':lineStep();break;
    case 'cancel':cancel();if(focus)practice();else settings();break;
    case 'stop':b.disabled=true;endRecording();say('正在整理录音…');break;
    case 'save':{
     if(trial||!onUse||!latest||latest.saved)break;
     b.disabled=true;d.close();await onUse(latest,original);break;
    }
   }
  }catch(e){fail(e)}
 };
 if(auto&&file)check(file).catch(fail);else settings();
}
