import * as ort from './speech/ort.js';
import './vendor/fflate.js';
import {files} from './speech-files.js';
import {lexicon,phones,assess,consensus} from './phonetics.js';
const names=Object.keys(files).filter(n=>n!=='ort.js');
const total=names.reduce((n,f)=>n+files[f][0],0);
let session,dict,progress=0;
async function asset(name,cache){
 const [length,sha]=files[name],url=new URL('./speech/'+name,location.href).href;
 const digest=async buf=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buf)),x=>x.toString(16).padStart(2,'0')).join('');
 let bytes;
 try{bytes=await (await cache?.match(url))?.arrayBuffer()}catch{}
 if(bytes?.byteLength!==length||await digest(bytes)!==sha){
  const reply=await fetch(url,{cache:'no-store'});
  if(!reply.ok)throw Error('语音包还没准备好，请连接学习站点再试。');
  bytes=await reply.arrayBuffer();
  if(bytes.byteLength!==length||await digest(bytes)!==sha)throw Error('语音包不完整，请重新打开陪读。');
  try{await cache?.put(url,new Response(bytes))}catch{}
 }
 progress+=length;
 postMessage({status:Math.floor(95*progress/total)});
 return new Uint8Array(bytes);
}
async function prepare(){
 if(session)return;
 progress=0;
 let cache;
 try{cache=await caches.open('yige-coach-hubert-1')}catch{}
 dict=JSON.parse(fflate.strFromU8(fflate.gunzipSync(await asset('words.gz',cache))));
 ort.env.wasm.numThreads=1;
 ort.env.wasm.proxy=false;
 ort.env.logLevel='error';
 ort.env.wasm.wasmBinary=await asset('ort-wasm-simd-threaded.wasm',cache);
 const parts=names.filter(n=>n.endsWith('.bin'));
 const bytes=new Uint8Array(parts.reduce((sum,n)=>sum+files[n][0],0));
 let offset=0;
 for(const part of parts){
  const data=await asset(part,cache);
  bytes.set(data,offset);offset+=data.length;
 }
 session=await ort.InferenceSession.create(bytes,{executionProviders:['wasm'],graphOptimizationLevel:'all'});
}
// Exclude silence, clipped signals and near-constant tones before recognition.
function clean(x){
 let peak=0,clip=0,energy=0;
 for(const v of x){peak=Math.max(peak,Math.abs(v));energy+=v*v;if(Math.abs(v)>.985)clip++}
 if(peak<.012||clip>x.length*.06||energy/x.length<2e-6)return null;
 let start=x.length,limit=0,active=0;
 const power=[];
 for(let j=0;j+320<=x.length;j+=320){
  let sum=0;
  for(let i=j;i<j+320;i++)sum+=x[i]**2;
  const rms=Math.sqrt(sum/320);
  if(rms>Math.max(.002,peak*.026)){
   start=Math.min(start,j);limit=j+320;active+=320;power.push(rms);
  }
 }
 if(active<1920||Math.max(...power)<1.35*Math.min(...power))return null;
 return x.subarray(Math.max(0,start-1800),limit+1800);
}
async function detect(x,padding){
 const samples=new Float32Array(x.length+2*padding);samples.set(x,padding);
 let avg=0,power=0;
 for(const v of samples){avg+=v;power+=v*v}
 avg/=samples.length;
 const sd=Math.sqrt(power/samples.length-avg**2+1e-7);
 for(let i=0;i<samples.length;i++)samples[i]=(samples[i]-avg)/sd;
 const input=new ort.Tensor('float32',samples,[1,samples.length]);
 let output;
 try{
  output=(await session.run({input_values:input})).logits;
  const data=output.data,width=output.dims[2],result=[];
  let last=-1;
  for(let j=0;j<data.length;j+=width){
   let k=0;
   for(let n=1;n<width;n++)if(data[j+n]>data[j+k])k=n;
   if(k<phones.length){
    let den=0;
    for(let n=0;n<width;n++)den+=Math.exp(data[j+n]-data[j+k]);
    if(k!==last)result.push({ph:phones[k],p:1/den});
    else result.at(-1).p=Math.max(result.at(-1).p,1/den);
   }
   last=k;
  }
  return result;
 }finally{input.dispose();output?.dispose()}
}
async function check(text,wave){
 const words=lexicon(text,dict),samples=clean(wave);
 if(!words)return {kind:'unsupported'};
 if(!samples||samples.length>16000*12)return {kind:'unclear'};
 const first=assess(words,await detect(samples,2400));
 // A changed amount of lead-in silence should not change which sound we flag.
 return first.kind==='practice'?consensus(first,assess(words,await detect(samples,950))):first;
}
let queue=Promise.resolve();
self.onmessage=({data})=>{
 queue=queue.then(async()=>{
  try{
   await prepare();
   const result=data.wave?await check(data.text,data.wave):{kind:'ready'};
   postMessage({id:data.id,result});
  }catch(e){
   postMessage({id:data.id,error:/^语音包/.test(e.message)?e.message:'设备暂时无法运行陪读，仍可跟读和保存录音。'});
  }
 });
};
