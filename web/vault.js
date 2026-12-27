import * as db from './store.js';

const magic=Uint8Array.of(89,73,71,69,52,0,1),limit=128*1024*1024;
const storage='yige.vault.status',autoWait=30*60*1000;
const stamp=ms=>new Date(ms).toLocaleString('zh-CN',{hour12:false});
const size=n=>n>=1048576?(n/1048576).toFixed(1)+' MB':Math.ceil(n/1024)+' KB';
const cloud=`<svg width="32" height="32" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M9 23H7a6 6 0 0 1 0-12 9 9 0 0 1 17.6 1A5.6 5.6 0 1 1 25 23h-2" fill="#fff"/><path d="M16 27V13m-5 5 5-5 5 5"/></svg>`;
const counts=s=>`${s.books?.length||0} 本绘本 · ${s.recordings.length+(s.books||[]).reduce((n,b)=>n+db.recordedCount(b),0)} 段录音`;
function status(){
 try{
  const {at,failed}=JSON.parse(localStorage.getItem(storage)||'{}');
  return failed?'自动存档未完成，请家长检查':at?'最近写入 '+stamp(+at):'由家长开启，先加密再存档';
 }catch{return '由家长开启，先加密再存档'}
}
function note(data){
 try{localStorage.setItem(storage,JSON.stringify(data))}catch{}
 document.querySelectorAll('.vaultStamp').forEach(e=>e.textContent=status());
}
export const vaultBanner=s=>`<section class="vaultBanner"><i>${cloud}</i><div><strong>家庭云存档</strong><small>${counts(s)}</small><small class="vaultStamp">${status()}</small></div><button data-do="cloud" class="primary">云端存档</button></section>`;

async function derive(password,salt,usage){
 const base=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,[usage]);
}
async function checkCurrent(rev){
 if((await db.latest())?.rev!==rev)throw Error('另一页的记录已更新，请刷新后再存档。');
}
async function seal(state,{salt,key}){
 await checkCurrent(state.rev);
 const zip=await db.makePack(state,true);
 if(zip.size+51>limit)throw Error('存档超过 128 MB，请先在成长档案中导出本机备份。');
 const head=new Uint8Array(35);
 head.set(magic);head.set(salt,7);crypto.getRandomValues(head.subarray(23));
 const box=await crypto.subtle.encrypt({name:'AES-GCM',iv:head.subarray(23),additionalData:head},key,await zip.arrayBuffer());
 await checkCurrent(state.rev);
 return new Blob([head,box],{type:'application/octet-stream'});
}
async function preview(state,blob,pass){
 if(blob.size>limit||blob.size<=51)throw Error('请使用不超过 128 MB 的 .yige 加密存档。');
 const bytes=new Uint8Array(await blob.arrayBuffer());
 if(!magic.every((v,i)=>bytes[i]===v))throw Error('请选择一格英语的 .yige 文件。普通 ZIP 请用成长档案导入。');
 const key=await derive(pass,bytes.subarray(7,23),'decrypt');
 let plain;
 try{plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.subarray(23,35),additionalData:bytes.subarray(0,35)},key,bytes.subarray(35))}
 catch{throw Error('存档口令不对或文件已损坏，本机记录没有改变。')}
 const data=await db.inspectBackup(new Blob([plain])).catch(()=>{throw Error('存档内容不完整，本机记录没有改变。')});
 return db.restorePlan(state,data);
}
async function request(path,token,body,provider){
 const headers={'X-Yige-Archive':'4'};
 if(token)headers.Authorization='Bearer '+token;
 if(provider)headers['X-Yige-Destination']=provider;
 const r=await fetch('/_vault/'+path,{method:'POST',headers,body,credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'same-origin'});
 if(!r.ok)throw Object.assign(Error(r.status===401?'请输入正确的家庭访问码。':r.status===409?'存档位置已改变，请重新打开云端存档。':'无法连接存档服务。可以先导出加密文件。'),{status:r.status});
 if(path.startsWith('get/'))return r.blob();
 return r.json();
}
async function save(box,token,provider){
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await box.arrayBuffer())),n=>n.toString(16).padStart(2,'0')).join('');
 const saved=await request('save',token,box,provider);
 if(digest!==saved.digest||box.size!==saved.size)throw Error('写入校验未通过，请保留本机数据并重试。');
 note({at:saved.time});
 return saved;
}

// Wait for a pause in practice. Use one encrypt-only key per opt-in device.
let timer,started=false,foreground=false;
function schedule(delay=45000){
 clearTimeout(timer);
 timer=setTimeout(()=>runAuto().catch(()=>{note({failed:true});schedule(autoWait)}),delay);
}
async function runAuto(){
 if(foreground||document.hidden)return;
 const run=async()=>{
  const cfg=await db.readAuto();
  if(!cfg)return;
  const state=await db.latest();
  if(!state||state.rev<=cfg.rev)return;
  const remaining=cfg.at+autoWait-Date.now();
  if(remaining>0)return schedule(remaining);
  const list=await request('list');
  if(!['icloud','folder'].includes(cfg.provider)||list.provider!==cfg.provider||cfg.dest!==list.dest)throw Error();
  const box=await seal(state,cfg);
  if(foreground||document.hidden||(await db.readAuto())?.id!==cfg.id)return;
  await save(box,'',cfg.dest);
  if((await db.readAuto())?.id===cfg.id)await db.writeAuto({...cfg,at:Date.now(),rev:state.rev},cfg.id);
 };
 if(navigator.locks)await navigator.locks.request('yige.auto',run);else await run();
}
export function startAuto(){
 if(started)return;
 started=true;
 window.addEventListener('yige:write',()=>schedule());
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule()});
 schedule();
}

const btn=(a,label,style='soft')=>`<button type="button" class="${style}" data-vault="${a}">${label}</button>`;
const field=(id,label,placeholder='')=>`<label>${label}<input type="password" minlength="1" maxlength="256" id="${id}" autocomplete="off" placeholder="${placeholder}" required></label>`;
const destLabel={icloud:'iCloud 云盘',folder:'指定文件夹',server:'家庭云服务器'};
export async function vaultPanel(get,update){
 if(foreground)return;
 foreground=true;
 const d=document.createElement('dialog');
 d.className='vault';d.setAttribute('aria-label','家庭云存档');
 document.body.append(d);
 let data={},token='',auto=null,busy=false,plan,source,download,authorized=true;
 const q=s=>d.querySelector(s);
 const say=m=>{if(q('.vaultMessage'))q('.vaultMessage').textContent=m};
 function screen(title,html){
  if(!d.isConnected||!authorized)return;
  d.innerHTML=`<header>${cloud}<div><small>家庭云存档</small><h2>${title}</h2></div><button type="button" data-vault="close" aria-label="关闭">×</button></header><section>${html}<p role="status" class="vaultMessage"></p></section>`;
  d.scrollTop=0;
 }
 function close(){
  authorized=false;token='';plan=source=download=auto=null;
  d.close();d.replaceChildren();d.remove();foreground=false;schedule();
  document.removeEventListener('visibilitychange',hide);
 }
 function hide(){
  if(document.hidden&&get().family?.active)close();
 }
 document.addEventListener('visibilitychange',hide);
 d.oncancel=e=>{e.preventDefault();if(!busy)close()};
 async function home(msg=''){
  plan=source=download=null;
  auto=await db.readAuto();
  try{data=await request('list',token)}
  catch(e){data={provider:e.status===401?'access':'offline',versions:[]};if(token)msg=e.message}
  const {provider:p,versions}=data;
  const label=destLabel[p],ready=!!label;
  const intro=p==='icloud'?'位置在「一格英语 / 家庭存档」。写入后由系统同步，请在“文件”中确认云端状态。':
   p==='folder'?'已连接家长指定的目录。若为同步盘，请在对应应用中确认同步。':
   p==='server'?'存入本家庭的服务器，可在其他设备输入访问码和口令恢复。':
   p==='access'?'输入家长提供的访问码连接家庭云。仅在本窗口使用。':
   '可以导出加密文件，保存到“文件”里的 iCloud 云盘。换设备时，选取该文件恢复。';
  screen(ready?label:p==='access'?'连接家庭云':'通过文件存档',`
   <div class="vaultInfo"><b>${counts(get())}</b><p>${intro}</p></div>
   ${msg?'<p class="vaultNotice"></p>':''}
   ${p==='access'?field('access','家庭访问码')+btn('connect','连接家庭云','primary'):''}
   ${ready?btn('new','新建加密存档','primary'):''}
   ${auto?`<div class="vaultRow"><small>自动存档已开启 · 仅在页面打开时</small>${btn('disable','关闭自动存档')}</div>`:''}
   <div class="vaultTools">${btn('file','导出加密文件',ready?'soft':'primary')}${btn('import','从文件恢复')}</div>
   <input type="file" id="vaultFile" accept=".yige,application/octet-stream" hidden>
   ${ready?`<h3>历史版本 · ${versions.length}</h3>${versions.length?versions.map((v,i)=>`<div class="vaultRow"><div>${stamp(+v.time)}<small>${size(+v.size)}</small></div>${btn('read-'+i,'预览恢复')}</div>`).join(''):'<p>还没有存档，第一次保存后会在这里显示。</p>'}`:''}
   <p>每次存档都保留一个完整版本，包含绘本原图、录音、课程、星星与奖励记录。家长密码只留在本机。</p>`);
  if(q('.vaultNotice'))q('.vaultNotice').textContent=msg;
 }
 function create(local){
  screen(local?'导出加密文件':'存入'+destLabel[data.provider],`<p>${counts(get())}。请设置独立的存档口令，换设备恢复时需要它。<b>忘记口令将无法找回。</b></p>
   ${field('phrase','存档口令','至少 10 个字符，建议使用长口令')}${field('again','再次输入口令')}
   ${!local&&['folder','icloud'].includes(data.provider)?`<label class="vaultOption"><input id="automatic" type="checkbox" ${auto&&auto.dest===data.dest?'checked':''}><span>练习后自动存档<small>仅在页面打开并暂停操作 45 秒后运行，最多每 30 分钟一次。此设备只保留加密用的密钥，每次新增一个版本。</small></span></label>`:''}
   ${btn(local?'makeFile':'save',local?'生成加密文件':'加密并保存','primary')}${btn('back','返回')}`);
 }
 function openPass(item){
  source=item;
  screen('解密并预览',`<p>${item instanceof Blob?'已选择加密文件':stamp(+item.time)} · ${size(item.size)}。先查看内容，确认后才会写入本机。</p>${field('phrase','该版本的存档口令')}${btn('preview','查看存档','primary')}${btn('back','返回')}`);
 }
 async function action(a){
  if(a==='close')return close();
  if(a==='back')return home();
  if(a==='disable'){
   await db.writeAuto(null);note({});return home('已关闭自动存档。以往版本仍在原位置。');
  }
  if(a==='connect'){token=q('#access').value.trim();if(!token)throw Error('请填写访问码。');return home()}
  if(a==='new'||a==='file')return create(a==='file');
  if(a==='import')return q('#vaultFile').click();
  if(a.startsWith('read-'))return openPass(data.versions[+a.slice(5)]);
  if(a==='save'||a==='makeFile'){
   const pass=q('#phrase').value,enable=q('#automatic')?.checked;
   if(pass.trim().length<10)throw Error('请使用至少 10 个字符的存档口令。');
   if(pass!==q('#again').value)throw Error('两次输入的存档口令不一致。');
   say('正在本机加密…');
   const salt=crypto.getRandomValues(new Uint8Array(16)),key=await derive(pass,salt,'encrypt');
   const state=get(),box=await seal(state,{key,salt});
   if(!authorized)return;
   if(a==='makeFile'){
    download=new File([box],'一格英语_'+Date.now()+'.yige',{type:box.type});
    screen('加密文件已生成',`<p>${size(box.size)}。请选择“存储到文件”，再选 iCloud 云盘。请保留存档口令。</p>${navigator.canShare?.({files:[download]})?btn('share','选择保存位置','primary'):''}${btn('download','下载 .yige 文件','soft')}${btn('back','返回')}`);
    return;
   }
   say('正在保存并核对文件…');
   const saved=await save(box,token,data.dest);
   let msg=`已写入并核对 ${size(saved.size)}。${data.provider==='icloud'?'请在 iCloud 云盘查看同步状态。':''}`;
   if(enable!==undefined){
    try{
     await db.writeAuto(enable?{id:crypto.randomUUID(),salt,key,provider:data.provider,dest:data.dest,at:Date.now(),rev:state.rev}:null);
     if(enable)msg+=' 已开启自动存档。';
    }catch{msg+=' 自动存档设置未保存，请检查本机存储权限。'}
   }
   return home(msg);
  }
  if(a==='download')return db.download(download,download.name);
  if(a==='share')return navigator.share({files:[download]});
  if(a==='preview'){
   const pass=q('#phrase').value;
   if(!pass)throw Error('请填写存档口令。');
   say('正在本机解密并检查录音…');
   const blob=source instanceof Blob?source:await request('get/'+encodeURIComponent(source.name),token);
   plan=await preview(get(),blob,pass);
   if(!authorized)return;
   const {date,count,clips,copies,lessons,runs,empty,next}=plan;
   const change=!!(count||clips||lessons||runs||empty&&(next.starIds.length||next.family?.gifts?.length));
   screen('恢复预览',`<p>存档时间 · ${stamp(date)}</p><div class="vaultInfo"><b>将新增 ${count} 本绘本 · ${clips} 段录音</b><p>${lessons} 节自建课 · ${runs} 次练习${copies?' · '+copies+' 本另存副本':''}</p></div>
    <p>${empty?'这台设备暂无学习记录，将同时恢复星星和奖励。':'已有绘本、录音、星星和奖励保持原样。相同记录自动跳过，有改动的同一本绘本将另存为副本。'}</p>
    ${change?btn('apply',empty?'确认恢复':'合并到本机','primary'):'<b>没有需要新增的记录。</b>'}${btn('back','返回')}`);
   return;
  }
  if(a==='apply'&&plan){
   const next=await db.save(plan.next,plan.adds);
   update(next);return home('已恢复到本机。请回到绘本查看和回听。');
  }
 }
 d.onclick=async e=>{
  const b=e.target.closest('[data-vault]');
  if(!b||busy)return;
  busy=true;b.disabled=true;say('');
  try{await action(b.dataset.vault)}
  catch(err){if(err.name!=='AbortError')say(err instanceof TypeError?'操作未完成，请检查连接或选择导出文件。':err.message)}
  finally{busy=false;b.disabled=false}
 };
 d.onchange=e=>{if(e.target.id==='vaultFile'&&e.target.files[0])openPass(e.target.files[0])};
 screen('正在检查存档位置…','');d.showModal();
 try{await home()}catch{say('无法读取存档设置，请刷新后重试。')}
}
