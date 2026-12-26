// Only saved takes enter this module. No photos, text-to-speech or remote services.
import {clip,download} from './store.js';
const rate=16000;
function waveHeader(count){
 const head=new ArrayBuffer(44),v=new DataView(head);
 const tag=(k,s)=>Array.from(s).forEach((ch,i)=>v.setUint8(k+i,ch.charCodeAt(0)));
 tag(0,'RIFF');v.setUint32(4,36+2*count,true);tag(8,'WAVEfmt ');v.setUint32(16,16,true);
 v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint32(28,2*rate,true);
 v.setUint16(32,2,true);v.setUint16(34,16,true);tag(36,'data');v.setUint32(40,2*count,true);
 return head;
}
export async function encode(takes,format,progress=()=>{},cancelled=()=>false){
 if(!takes.length)throw Error('请先保存一段录音。');
 if(takes.reduce((n,t)=>n+t.duration,0)>2400)throw Error('超过 40 分钟，请分开导出。');
 const encoder=format==='mp3'?new (await import('./vendor/lamejs.js')).Mp3Encoder(1,rate,64):null;
 // A single offline context resamples all the different local recording formats.
 const ctx=new OfflineAudioContext(1,1,rate),parts=[];
 let count=0;
 for(const [index,t] of takes.entries()){
  if(cancelled())return;
  progress(index+1,takes.length);
  const item=await clip(t.id);
  if(!item)throw Error('有一段录音找不到了，请重新打开绘本。');
  const a=await ctx.decodeAudioData(await item.arrayBuffer());
  const samples=a.getChannelData(0);
  const pcm=new Int16Array(samples.length+(index===takes.length-1?0:5600));
  for(let j=0;j<samples.length;j++)pcm[j]=Math.round(Math.max(-1,Math.min(1,samples[j]))*32767);
  count+=pcm.length;
  if(count>rate*4000)throw Error('录音太长，请分开导出。');
  if(!encoder){parts.push(pcm);continue}
  for(let j=0;j<pcm.length;j+=1152){
   const bytes=encoder.encodeBuffer(pcm.subarray(j,j+1152));
   if(bytes.length)parts.push(bytes);
   if(j%115200===0){
    await new Promise(resolve=>setTimeout(resolve,0));
    if(cancelled())return;
   }
  }
 }
 if(encoder)parts.push(encoder.flush());
 else parts.unshift(waveHeader(count));
 return new Blob(parts,{type:encoder?'audio/mpeg':'audio/wav'});
}

export function exportAudio(title,groups){
 groups=groups.filter(g=>g.takes.length);
 if(!groups.length)throw Error('请先保存一段录音。');
 const panel=document.createElement('dialog');
 panel.className='audioOut';
 panel.setAttribute('aria-labelledby','outTitle');
 panel.innerHTML=`<header><h2 id="outTitle">导出我的录音</h2><button class="round" aria-label="关闭">×</button></header>
 <section><strong class="outTitle"></strong>
 <label>导出范围<select aria-label="导出范围"></select></label>
 <fieldset><legend>选择格式</legend><div>
 <label><input type="radio" name="format" value="mp3" checked><span><b>MP3</b><small>文件小，方便分享</small></span></label>
 <label><input type="radio" name="format" value="wav"><span><b>WAV</b><small>未压缩，适合留存</small></span></label>
 </div></fieldset>
 <p class="outPrivacy">只包含自己的录音，不含书页照片和示范音。<br>分享前请确认作品授权和接收人。</p>
 <div class="outStatus" role="status"></div>
 <div class="outActions"><button class="primary" disabled>保存文件</button><button class="soft" disabled hidden>分享录音</button></div></section>`;
 const get=s=>panel.querySelector(s),pick=get('select'),save=get('.primary'),share=get('.soft'),status=get('.outStatus');
 get('strong').textContent=title;
 groups.forEach((g,i)=>pick.add(new Option(g.label,String(i))));
 document.body.append(panel);panel.showModal();
 let run=0,file;
 panel.onclose=()=>{run++;panel.remove()};
 get('.round').onclick=()=>panel.close();
 async function prepare(){
  const id=++run,group=groups[pick.selectedIndex],fmt=get('input:checked').value;
  file=null;save.disabled=share.disabled=true;
  const stale=()=>id!==run||!panel.open;
  try{
   const blob=await encode(group.takes,fmt,(i,n)=>{status.textContent='正在本机整理录音 '+i+' / '+n},stale);
   if(stale())return;
   const name=title.replace(/[^\u4e00-\u9fffa-zA-Z0-9 -]/g,'_').slice(0,45);
   file=new File([blob],'我的朗读_'+name+'_'+group.suffix+'.'+fmt,{type:blob.type});
   save.textContent='保存 '+fmt.toUpperCase();save.disabled=false;
   share.hidden=!(navigator.share&&navigator.canShare?.({files:[file]}));
   share.disabled=false;
   status.textContent=(blob.size<1024*1024?Math.ceil(blob.size/1024)+' KB':(blob.size/1048576).toFixed(1)+' MB')+(share.hidden?' · 保存后可发送给微信好友':' · 文件已准备好');
  }catch(e){if(!stale())status.textContent=e.name==='Error'?e.message:'生成失败，请换一种格式或导出原始备份。'}
 }
 panel.onchange=prepare;
 save.onclick=()=>{if(file){download(file,file.name);panel.close()}};
 share.onclick=async()=>{
  if(!file)return;
  try{await navigator.share({files:[file]});panel.close()}
  catch(e){if(e.name!=='AbortError')status.textContent='此设备不能直接分享，请先保存文件。'}
 };
 prepare();
}
