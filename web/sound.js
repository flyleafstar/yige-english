import {campText} from './camp.js';
import {prefs,selectVoice,scripts,stretch} from './voices.js';
import {spoken,storyPath} from './story-data.js';
import {moreAudio} from './moreAudio.js';
import {defaults,models,units,isTarget,hasLongA,blendable} from './lessons.js';
let ctx, source, token=0, currentWord, busy=false;
const decoded=new Map();
let warn=()=>{};
export function onWarning(fn){warn=fn}
export function unlock(){
 const Cls=window.AudioContext||window.webkitAudioContext;
 if(!ctx && Cls)ctx=new Cls();
 if(ctx&&ctx.state!=='running')ctx.resume().catch(()=>{});
}
export function stop(){
 token++;
 if(source){try{source.stop()}catch{}source=null}
 currentWord?.cancel();
 document.querySelectorAll('.sounding').forEach(b=>b.classList.remove('sounding'));
}
async function local(path){
 if(!decoded.has(path)){
   if(decoded.size>60)decoded.delete(decoded.keys().next().value);
   decoded.set(path,fetch('audio/'+path).then(r=>{if(!r.ok)throw Error();return r.arrayBuffer()}).then(a=>ctx.decodeAudioData(a)));
 }
 try{return await decoded.get(path)}catch(e){decoded.delete(path);throw e}
}
function speech(text,lang,voice,pace=1){
 const synth=window.speechSynthesis;
 if(!synth||!voice||!window.SpeechSynthesisUtterance)return false;
 return new Promise(done=>{
  const u=new SpeechSynthesisUtterance(text);
  let timer;
  const finish=ok=>{
   if(currentWord?.utterance!==u)return;
   clearTimeout(timer);currentWord=null;done(ok);
  };
  currentWord={utterance:u,cancel:()=>{finish(false);synth.cancel()}};
  u.voice=voice;u.lang=voice.lang;u.rate=(lang==='zh' ? .94 : .91)*pace;
  u.onend=()=>finish(true);u.onerror=()=>finish(false);
  timer=setTimeout(()=>{if(currentWord?.utterance===u)currentWord.cancel()},Math.max(6800,text.length*290+3800));
  try{synth.speak(u)}catch{finish(false)}
 });
}
export const delay=t=>new Promise(resolve=>setTimeout(resolve,t));
export const guide=name=>({text:scripts[name],file:'guide/'+name+'.mp3',lang:'zh'});
export const letter=c=>'openlettersounds/'+c+'.wav';
const starter=new Set(defaults.flatMap(c=>c.words));
export const pronounce=w=>({text:w,file:starter.has(w)?'voices/american/'+w+'.mp3':spoken.has(w)?'stories/words/'+w+'.mp3':models.includes(w)||moreAudio.has(w)?'words/'+w+'.mp3':null,lang:'en',word:true});
export const example=(text,file,narrator=false)=>({text,file,lang:'en',narrator});
export const storyVoice=(code,p,j=0,lang='en')=>({file:storyPath(code,p,j,lang),lang,narrator:true});
// Additional family narration stays outside the public bundle and the offline manifest.
let extra=[],loading;
export function openLocalVoices(){
 if(!loading)loading=loadFamilyVoices();
 return loading;
}
async function loadFamilyVoices(){
 if(!['127.0.0.1','localhost'].includes(location.hostname))return;
 try{
  const res=await fetch('local/voice/narrators.json',{cache:'no-store'});
  if(res.ok){
   const data=await res.json();
   if(Array.isArray(data))extra=data;
  }
 }catch{}
}
const demo=campText.flat();
export const hasTakes=text=>demo.includes(text)||extra.includes(text);
async function alternative(text,choice){
 const v=choice==='british'?'british':'american';
 const n=demo.indexOf(text);
 if(n>=0)return local('voices/'+v+'/'+n+'.mp3');
 const j=extra.indexOf(text);
 if(j>=0)return local('../local/voice/'+v+'/'+j+'.mp3');
}
async function speakSample(item,id){
 const {lang,text,file,narrator,word}=item;
 const opt=item.settings||prefs,choice=opt[lang],voice=selectVoice(lang,!file&&choice==='pack'?'auto':choice);
 const pace=lang==='en'?opt.pace:1;
 if(!narrator&&lang==='zh'&&text&&['auto','light','kind'].includes(choice)){
  try{
   const data=await local(file.replace('guide/','voices/'+(choice==='light'?'light':'kind')+'/'));
   return playBuffer(data,id,1,true);
  }catch{if(id!==token)return false}
 }
 const usePack=['american','british','auto'].includes(choice);
 if(!narrator&&!word&&lang==='en'&&usePack&&hasTakes(text)){
  try{
   const data=await alternative(text,choice);
   if(data)return playBuffer(data,id,pace,true);
  }catch{if(id!==token)return false}
 }
 if(text&&!narrator&&((!usePack&&choice!=='pack')||lang==='zh'||!file)){
  if(voice&&await speech(text,lang,voice,pace))return true;
  if(id!==token)return false;
 }
 if(!file){
  warn('找不到本地英语声音，请在设备设置里添加英语朗读声音，或先听内置绘本。');return false;
 }
 const data=file instanceof Blob?await ctx.decodeAudioData(await file.arrayBuffer()):await local(file);
 if(id!==token)return false;
 const isModel=!word&&!narrator&&lang==='en';
 const speed=isModel&&choice!=='pack'?pace*.91:pace;
 return playBuffer(data,id,speed,true);
}
function level(data){
 const x=data.getChannelData(0);
 let power=0,count=0,peak=0;
 for(let j=0;j<x.length;j++){
  const v=Math.abs(x[j]);if(v>peak)peak=v;
  if(v>.012){power+=v*v;count++}
 }
 return count?Math.min(.925/peak,1.55,.14/Math.sqrt(power/count)):1;
}
async function playBuffer(data,id,rate=1,balance=false){
 if(id!==token)return false;
 if(ctx.state!=='running')await ctx.resume();
 if(id!==token)return false;
 await new Promise(resolve=>{
  const node=ctx.createBufferSource();
  node.buffer=stretch(ctx,data,rate);
  if(balance){
   const gain=ctx.createGain();gain.gain.value=level(data);
   node.connect(gain);gain.connect(ctx.destination);
  }else node.connect(ctx.destination);
  source=node;
  node.onended=()=>{if(source===node)source=null;resolve()};node.start();
 });
 return id===token;
}
export async function play(list,control){
 if(busy)return false;
 stop();unlock();
 const id=token;
 control?.classList.add('sounding');
 try{
  for(const item of list){
   if(id!==token)return false;
   if(!item)continue;
   if(typeof item==='number'){await delay(item);continue}
   if(typeof item==='function'){item();continue}
   if(item.lang){
    if(!await speakSample(item,id))return false;
   }else if(typeof item==='string'&&item.startsWith('speak:')){
    if(!await speakSample(example(item.slice(6)),id))return false;
   }else{
    const data=item instanceof Blob?await ctx.decodeAudioData(await item.arrayBuffer()):await local(item);
    if(!await playBuffer(data,id))return false;
   }
  }
  return id===token;
 }catch{
  if(id===token)warn('没有播放成功，点喇叭再试一次。');
  return false;
 }finally{if(id===token)control?.classList.remove('sounding')}
}

export const unitSound=(w,b)=>isTarget(w,b)?'ey.mp3':blendable(w)?letter(b):null;
export function blend(word,mark=()=>{}){
 if(!blendable(word)&&!hasLongA(word))return [pronounce(word)];
 return [...units(word).flatMap((c,i)=>{
  const sound=unitSound(word,c);
  return sound?[()=>mark(i),sound,150]:[];
 }),()=>mark(-1),140,pronounce(word)];
}
if(window.speechSynthesis)speechSynthesis.getVoices();

// Store a standard, small mono WAV when the browser can decode its recording.
async function standardize(blob,elapsed){
 let data;
 try{data=await ctx.decodeAudioData(await blob.arrayBuffer())}
 catch{
  return {blob,duration:elapsed,ext:blob.type.includes('mp4')?'m4a':blob.type.includes('ogg')?'ogg':'webm'};
 }
 const pcm=data.getChannelData(0);
 let power=0,peak=0;
 for(const s of pcm){power+=s*s;peak=Math.max(peak,Math.abs(s))}
 if(peak<.01||Math.sqrt(power/pcm.length)<.0015||data.duration<.38)throw Error('声音有点小，靠近一点再试试吧。');
 const hz=16000,n=Math.floor(data.duration*hz),raw=new ArrayBuffer(44+n*2),view=new DataView(raw);
 const write=(off,s)=>[...s].forEach((c,i)=>view.setUint8(off+i,c.charCodeAt(0)));
 write(0,'RIFF');view.setUint32(4,36+n*2,true);write(8,'WAVEfmt ');view.setUint32(16,16,true);
 view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,hz,true);view.setUint32(28,hz*2,true);
 view.setUint16(32,2,true);view.setUint16(34,16,true);write(36,'data');view.setUint32(40,n*2,true);
 const scale=Math.min(3,.92/peak),step=data.sampleRate/hz;
 for(let i=0;i<n;i++){
   const a=Math.floor(i*step),b=Math.max(a+1,Math.floor((i+1)*step));let sum=0;
   for(let j=a;j<b;j++)sum+=pcm[j]||0;
   view.setInt16(44+i*2,Math.round(scale*32767*sum/(b-a)),true);
 }
 return {blob:new Blob([raw],{type:'audio/wav'}),duration:data.duration,ext:'wav'};
}
let session=null;
export const recording=()=>!!session;
export function endRecording(discard=false){
 const s=session;if(!s)return;
 if(discard){s.cancelled=true;session=null;busy=false}
 clearInterval(s.timer);
 if(s.rec?.state==='recording')s.rec.stop();
 s.stream?.getTracks().forEach(t=>t.stop());
}
export async function record(onTick,onResult,onError,seconds=10){
 if(session)return;
 stop();unlock();busy=true;
 const s={};session=s;
 const fail=message=>{if(session===s){endRecording(true);onError(message)}};
 if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){
   return fail('这里不能录音。请用本机链接或 HTTPS 打开，也可以直接跟读。');
 }
 try{
  const stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true}});
  if(s.cancelled){stream.getTracks().forEach(t=>t.stop());return}
  s.stream=stream;
  const type=['audio/mp4','audio/webm;codecs=opus','audio/ogg;codecs=opus'].find(m=>MediaRecorder.isTypeSupported(m));
  const rec=new MediaRecorder(stream,type?{mimeType:type}:undefined);s.rec=rec;
  const chunks=[];rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
  rec.onerror=()=>fail('录音中断了，请再试一次。');
  rec.onstop=async()=>{
    clearInterval(s.timer);stream.getTracks().forEach(t=>t.stop());
    if(s.cancelled)return;
    const elapsed=(performance.now()-s.start)/1000;
    if(!chunks.length||elapsed<.4)return fail('时间太短了，再读一遍吧。');
    try{
      const result=await standardize(new Blob(chunks,{type:rec.mimeType||chunks[0].type}),elapsed);
      if(s.cancelled)return;
      session=null;busy=false;onResult(result);
    }catch(e){fail(e.message)}
  };
  rec.start();s.start=performance.now();onTick(0);
  s.timer=setInterval(()=>{const n=(performance.now()-s.start)/1000;onTick(n);if(n>=seconds)endRecording()},100);
 }catch(e){fail(e.name==='NotAllowedError'?'麦克风未获允许。可在浏览器网站设置里允许麦克风，或直接跟读。':'没有找到可用的麦克风，可以直接跟读。')}
}
