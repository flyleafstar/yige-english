let engine,id=0,idle;
const pending=new Map();
function reset(message){
 clearTimeout(idle);
 engine?.terminate();engine=null;
 for(const req of pending.values()){
  clearTimeout(req.timeout);req.reject(Error(message));
 }
 pending.clear();
}
export const release=()=>reset('陪读已暂停。');
export async function samples(blob){
 const offline=new (window.OfflineAudioContext||window.webkitOfflineAudioContext)(1,16000,16000);
 const data=await offline.decodeAudioData(await blob.arrayBuffer());
 return data.getChannelData(0).slice();
}
export async function listenFor(text,blob,progress){
 const wave=blob?await samples(blob):null;
 if(wave&&wave.length>16e3*16)return {kind:'unclear'};
 if(!engine){
  engine=new Worker(new URL('./coach-worker.js',import.meta.url),{type:'module'});
  engine.onerror=()=>reset('陪读加载失败，请检查网络或重新打开应用。');
  engine.onmessage=({data})=>{
   if(data.status!=null){for(const req of pending.values())req.progress?.(data.status);return}
   const req=pending.get(data.id);
   if(!req)return;
   pending.delete(data.id);clearTimeout(req.timeout);
   if(data.error){req.reject(Error(data.error));reset(data.error);return}
   req.resolve(data.result);
   if(!pending.size)idle=setTimeout(release,120000);
  };
 }
 clearTimeout(idle);
 return new Promise((resolve,reject)=>{
  const key=++id,timeout=setTimeout(()=>reset('这次等得有点久。先保留录音，稍后再试。'),90000);
  pending.set(key,{resolve,reject,timeout,progress});
  engine.postMessage({id:key,text,wave},wave?[wave.buffer]:[]);
 });
}
window.addEventListener('pagehide',release);
