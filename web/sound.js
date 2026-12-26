import {moreAudio} from './moreAudio.js';
import {models,units,isTarget,hasLongA,blendable} from './lessons.js';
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
 if(currentWord){speechSynthesis.cancel();currentWord=null}
 document.querySelectorAll('.sounding').forEach(b=>b.classList.remove('sounding'));
}
async function local(path){
 if(!decoded.has(path)){
   if(decoded.size>60)decoded.delete(decoded.keys().next().value);
   decoded.set(path,fetch('audio/'+path).then(r=>{if(!r.ok)throw Error();return r.arrayBuffer()}).then(a=>ctx.decodeAudioData(a)));
 }
 try{return await decoded.get(path)}catch(e){decoded.delete(path);throw e}
}
function speech(word){
 const synth=window.speechSynthesis;
 const voices=synth?.getVoices().filter(v=>v.localService&&/^en[-_]/i.test(v.lang))||[];
 const voice=voices.find(v=>v.name==='Samantha')||voices.find(v=>v.lang==='en-US')||voices[0];
 if(!voice){warn('设备没有可用的本地英语语音，请在系统设置中添加英语朗读声音。');return false}
 return new Promise(done=>{
  const u=new SpeechSynthesisUtterance(word);currentWord=u;u.voice=voice;u.lang=voice.lang;u.rate=.79;
  u.onend=()=>{if(currentWord===u)currentWord=null;done(true)};
  u.onerror=()=>{if(currentWord===u){currentWord=null;warn('英语示范播放失败，请检查本机英语朗读声音。')}done(false)};
  synth.speak(u);setTimeout(()=>{if(currentWord===u){synth.cancel();currentWord=null;done(false)}},Math.max(5000,word.length*190+3000));
 });
}
export const delay=t=>new Promise(resolve=>setTimeout(resolve,t));
export const guide=name=>'guide/'+name+'.mp3';
export const letter=c=>'openlettersounds/'+c+'.wav';
export const pronounce=w=>models.includes(w)||moreAudio.has(w)?'words/'+w+'.mp3':'speak:'+w;
export async function play(list,control){
 if(busy)return;
 stop();unlock();
 const id=token;
 control?.classList.add('sounding');
 for(const item of list){
   if(id!==token)break;
   if(!item)continue;
   if(typeof item==='number'){await delay(item);continue}
   if(typeof item==='function'){item();continue}
   if(typeof item==='string'&&item.startsWith('speak:')){if(!await speech(item.slice(6))){if(id===token)control?.classList.remove('sounding');return false}continue}
   try{
    const data=item instanceof Blob ? await ctx.decodeAudioData(await item.arrayBuffer()) : await local(item);
    if(id!==token)break;
    if(ctx.state!=='running')await ctx.resume();
    if(id!==token)break;
    await new Promise((resolve,reject)=>{
      const node=ctx.createBufferSource();
      node.buffer=data;node.connect(ctx.destination);source=node;
      node.onended=()=>{if(source===node)source=null;resolve()};node.start();
    });
   }catch{if(id===token)warn('没有播放成功，点喇叭再试一次。');return false}
 }
 if(id===token)control?.classList.remove('sounding');return id===token;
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
