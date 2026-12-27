// Parent settings, PIN verifier, stars and redemptions belong to this device.
// They are deliberately absent from shareable story packs and course backups.
import {icons} from './icons.js';
import {stop,recording} from './sound.js';
import {latest} from './store.js';
const text=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const icon=(k,n=20)=>`<svg width="${n}" height="${n}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" fill="${k==='star'?'#ffc439':'none'}" aria-hidden="true">${icons[k]}</svg>`;
const star=icon('star',23);
const button=(id,label,cls='soft',disabled=false)=>`<button type="button" class="${cls}" data-family="${id}" ${disabled?'disabled':''}>${label}</button>`;
const close=button('close',icon('x')+'<span class="srReward">关闭</span>','round');
const balance=s=>(s.starIds||[]).length-(s.family?.history||[]).reduce((n,r)=>n+r.cost,0);
export const badge=s=>button('rewards',star+'<b>'+balance(s)+'</b><span> 星星</span>'+(s.family?.active?icon('lock-keyhole',15):''),'coin');
const thumb=g=>`<img alt="" src="${g.photo||'art/chest.webp'}">`;
const giftPic=(g,i)=>g.photo?button('zoom-'+i,thumb(g)+'<span class="srReward">放大查看'+text(g.name)+'</span>','zoomGift'):thumb(g);
function meter(g,n){
 return `<span class="goalMeter"><i style="width:${Math.min(100,n*100/g.cost)}%"></i></span>
  <small>${n>=g.cost?'够啦，可以兑换！':'还差 '+(g.cost-n)+' 颗星'} · ${n} / ${g.cost}</small>`;
}
export function goalBanner(s){
 const g=s.family?.gifts[0],n=balance(s);
 return button('rewards',`${g?thumb(g):'<img src="art/sticker8.webp" alt="">'}<span><strong>${g?text(g.name):'星星奖励'}</strong>
 ${g?meter(g,n):'<small>已有 '+n+' 颗星 · 家长设置</small>'}</span>${icon('chevron-right',17)}`,'goalBanner');
}
const dlg=document.createElement('dialog');dlg.className='rewards';
dlg.setAttribute('aria-labelledby','rewardHeading');
const $=s=>dlg.querySelector(s);
let get,save,refresh,lock=false,processing=false,editor,auth,privileged=false;
const family=()=>get().family||{gifts:[],history:[],active:false};
const active=()=>!!family().active;
function screen(title,html){
 dlg.innerHTML=`<header><h2 id="rewardHeading">${title}</h2>${lock?'':close}</header><section>${html}<p class="rewardMsg" role="status"></p></section>`;
 if(!dlg.open)dlg.showModal();
 dlg.scrollTop=0;
}
function message(s){const note=$('.rewardMsg');if(note){note.textContent=s;note.scrollIntoView({block:'nearest'})}}
function dismiss(){if(!lock){privileged=false;auth=null;editor=null;pendingAction=null;dlg.close();dlg.replaceChildren()}}
function hub(note=''){
 privileged=false;auth=null;editor=null;pendingAction=null;
 const f=family(),n=balance(get());
 screen('我的星星',`
 <div class="starBank"><img src="art/sticker8.webp" alt=""><div><strong>${star} ${n} 颗可用</strong><small>累计 ${get().starIds.length} 颗 · 已兑换 ${get().starIds.length-n} 颗</small></div></div>
 ${note?'<p class="rewardOk">'+text(note)+'</p>':''}
 <p class="rule">周计划每站首次完成得 1 颗星，重复练习不加星。自由练习时，闯过一关、拼完一轮关键词或首次录齐一页各得 1 颗星。</p>
 ${f.gifts.length?f.gifts.map((g,i)=>`<div class="gift">${giftPic(g,i)}<div><strong>${text(g.name)}</strong>${meter(g,n)}</div>
 ${button('redeem-'+i,n>=g.cost?'兑换':g.cost+' 星',n>=g.cost?'primary':'soft',n<g.cost)}</div>`).join(''):
 '<div class="noGift"><b>想用星星换什么？</b><p>请家长设置奖品，可以上传图片。</p></div>'}
 <div class="parentLinks">${button('settings',icon('settings-2')+'家长设置','outline')}${button('focus',icon('lock-keyhole',18)+(f.active?'退出专注':'开启专注'),f.active?'outline':'primary')}</div>
 ${f.history.length?`<details><summary>兑换记录 · ${f.history.length} 次</summary>${f.history.map(r=>`<p class="trade">${new Date(r.time).toLocaleDateString('zh-CN')} · ${text(r.name)} <b>−${r.cost} 星</b></p>`).join('')}</details>`:''}
 <details><summary>如何在 iPad 上禁止切换应用？</summary><p class="rule">打开「设置 → 辅助功能 → 引导式访问」，先设系统密码。打开一格英语，连按三次顶部按钮或主屏幕按钮，选择引导式访问并开始。仅用网页专注模式无法禁止系统切换。</p></details>`);
}
function settings(){
 if(!privileged)return;
 const f=family();
 screen('家长设置',`
 <p class="rule">每件奖品都能单独定价。排在第一的奖品会显示在首页。</p>
 ${f.gifts.map((g,i)=>`<div class="gift">${giftPic(g,i)}<div><strong>${text(g.name)}</strong><small>${g.cost} 颗星</small></div>
 ${button('edit-'+i,'编辑','soft')}</div>`).join('')}
 ${button('new',icon('plus')+'添加奖品','primary full')}
 <div class="parentLinks">${button('change','修改家长密码','outline')}${button('rewards','完成设置','soft')}</div>
 <p class="rule">本机保存奖品和星星。导出绘本和课程时不会带上你的密码、奖品图片或兑换记录。</p>`);
}
function editGift(index=-1){
 if(!privileged)return;
 const old=family().gifts[index];
 editor={index,photo:old?.photo||'',loading:false};
 screen(old?'编辑奖品':'添加奖品',`
 <form data-task="gift" class="familyForm">
 <label>奖品名称<input id="giftName" value="${text(old?.name||'')}" maxlength="32" placeholder="例如，奥特曼卡包" required></label>
 <label>需要几颗星<input id="giftCost" type="number" min="1" max="9999" step="1" inputmode="numeric" required value="${old?.cost||10}"></label>
 <label class="uploadGift">${thumb(editor)}<span>${icon('image-up',23)} 上传奖品截图<small>选照片或截图，保存在本机</small></span><input id="giftFile" type="file" accept="image/*"></label>
 ${old?button('removePhoto','去掉图片','textBtn'):''}
 <label class="pinGift"><input id="pinGift" type="checkbox" ${index<1?'checked':''}> 在首页显示这件奖品</label>
 <button class="primary full" type="submit">保存奖品</button></form>
 <div class="parentLinks">${button('backSettings','返回','textBtn')}${old?button('remove','移除奖品','textBtn remove'):''}</div>`);
}
async function photo(file){
 if(!editor||!file)return;
 const e=editor;
 if(file.size>25000000)throw Error('请使用小于 25 MB 的图片。');
 e.loading=true;
 const image=new Image(),src=URL.createObjectURL(file);
 try{
  image.src=src;await image.decode();
  if(editor!==e||!privileged)return;
  const canvas=document.createElement('canvas'),scale=Math.min(1,840/Math.max(image.width,image.height));
  canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
  const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(image,0,0,canvas.width,canvas.height);
  e.photo=canvas.toDataURL('image/jpeg',.82);$('.uploadGift img').src=e.photo;message('图片已选好，点保存即可。');
 }catch{if(editor===e)message('图片打不开，请换一张 JPG 或 PNG。')}
 finally{URL.revokeObjectURL(src);e.loading=false}
}
async function update(change){
 const before=family();
 const next={...before,...change};
 await save(next);
 refresh();
 if(next.active!==before.active||next.pin!==before.pin)try{localStorage.setItem('lili.mode',get().rev+'-'+crypto.randomUUID())}catch{}
}
async function saveGift(remove=false){
 if(!privileged||!editor)return;
 if(editor.loading)return message('正在处理图片，请稍候。');
 const {index,photo}=editor,gifts=family().gifts.slice();
 if(!remove){
  const name=$('#giftName').value.trim(),cost=Number($('#giftCost').value);
  if(!name||!Number.isInteger(cost)||cost<1||cost>9999)return message('请填写奖品名和 1 到 9999 的整数星数。');
  const g={name,cost,photo,id:gifts[index]?.id||crypto.randomUUID()};
  if(index>=0)gifts.splice(index,1);
  gifts.splice($('#pinGift').checked?0:index<=0?gifts.length:index,0,g);
 }else if(index>=0)gifts.splice(index,1);
 await update({gifts});editor=null;settings();message(remove?'已移除奖品。':'奖品已保存。');
}
async function verifier(code,salt=Array.from(crypto.getRandomValues(new Uint8Array(16)))){
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(code),'PBKDF2',false,['deriveBits']);
 const bytes=await crypto.subtle.deriveBits({name:'PBKDF2',salt:new Uint8Array(salt),iterations:600000,hash:'SHA-256'},key,256);
 return {salt,value:btoa(String.fromCharCode(...new Uint8Array(bytes)))};
}
function ask(kind,gift){
 const create=!family().pin||kind==='change';
 auth={kind,gift,create};
 const label={settings:'进入家长设置',change:'修改家长密码',redeem:'请家长确认兑换',focus:active()?'退出专注模式':'开启专注模式',unlock:'请家长解锁',permit:'需要家长同意'};
 const title=create&&kind!=='change'?'设置家长密码':label[kind];
 const desc=kind==='redeem'?`兑换「${text(gift.name)}」将扣除 ${gift.cost} 颗星，兑换后剩 ${balance(get())-gift.cost} 颗。`:
 kind==='focus'&&!active()?'专注期间，离开后返回、导出和退出专注都需要家长密码。要禁止切换应用，请同时开启 iPad「引导式访问」。':
 kind==='unlock'?'专注模式已暂停，请家长输入密码继续。':'';
 screen(title,`<form data-task="auth" class="familyForm">
 ${desc?'<p class="rule">'+desc+'</p>':''}
 ${create?'<p class="rule">由家长设置 4 至 8 位数字，请妥善记住。密码只在本设备验证，不支持在线找回。</p>':''}
 <label>${create?'新密码':'家长密码'}<input type="password" id="parentCode" inputmode="numeric" minlength="4" maxlength="8" autocomplete="off" pattern="[0-9]{4,8}" required placeholder="4 至 8 位数字"></label>
 ${create?'<label>确认密码<input type="password" id="parentAgain" inputmode="numeric" minlength="4" maxlength="8" required autocomplete="off" placeholder="再输入一次"></label>':''}
 <button class="primary full" type="submit">${kind==='redeem'?'确认兑换':kind==='unlock'?'继续学习':create?'保存密码并继续':'确认'}</button>
 ${!lock?button('rewards','取消','textBtn'):''}</form>`);
 $('#parentCode').focus();
}
let pendingAction;
async function verify(){
 const attempt=auth;
 if(!attempt)return;
 const {kind,create,gift}=attempt;
 const code=$('#parentCode').value;
 if(!/^\d{4,8}$/.test(code))return message('请输入 4 至 8 位数字。');
 const f=family();
 if(create){
  if(code!==$('#parentAgain').value)return message('两次输入不一致，请再试一次。');
  const pin=await verifier(code);
  if(auth!==attempt)return;
  await update({pin});
 }else{
  const retry=JSON.parse(localStorage.getItem('lili.retry')||'{}');
  if(retry.until>Date.now())return message('请等待 '+Math.ceil((retry.until-Date.now())/1000)+' 秒再试。');
  const check=await verifier(code,f.pin.salt);
  if(auth!==attempt)return;
  if(check.value!==f.pin.value){
   const n=(retry.n||0)+1;
   localStorage.setItem('lili.retry',JSON.stringify(n>=5?{n:0,until:Date.now()+30000}:{n}));
   $('#parentCode').value='';$('#parentCode').focus();return message(n>=5?'连续输错 5 次，请等 30 秒。':'密码不对，请再试一次。');
  }
  localStorage.removeItem('lili.retry');
 }
 if(auth!==attempt)return;
 auth=null;
 if(kind==='unlock'){lock=false;dismiss();return}
 if(kind==='permit'){const action=pendingAction;dismiss();await action?.();return}
 if(kind==='focus'){
  await update({active:!f.active});
  hub(active()?'已开启专注模式，退出需要家长密码。':'已退出专注模式。');return;
 }
 if(kind==='redeem'){
  if(!f.gifts.includes(gift)||balance(get())<gift.cost)return hub('星星不足或奖品已变更。');
  await update({history:[{name:gift.name,cost:gift.cost,id:gift.id,time:Date.now()},...f.history]});
  hub('兑换成功！已扣除 '+gift.cost+' 颗星，请家长发放「'+gift.name+'」。');return;
 }
 privileged=true;settings();
}
async function action(k){
 const [act,num]=k.split('-');
 if(act==='close')return dismiss();
 if(act==='rewards'){if(!lock){stop();hub()}return}
 if(lock)return;
 if(act==='zoom'){
  const g=family().gifts[+num];
  if(g?.photo)screen(text(g.name),'<img class="rewardZoom" alt="奖品图片" src="'+g.photo+'">'+button(privileged?'backSettings':'rewards','返回','soft full'));
  return;
 }
 if(act==='redeem'){
  const g=family().gifts[+num];
  if(g&&balance(get())>=g.cost)ask('redeem',g);
  return;
 }
 if(act==='settings'||act==='focus')return ask(act);
 if(!privileged)return;
 if(act==='change')return ask('change');
 if(act==='backSettings'){editor=null;return settings()}
 if(act==='new'||act==='edit')return editGift(act==='new'?-1:+num);
 if(act==='removePhoto'){editor.photo='';$('.uploadGift img').src='art/chest.webp';return}
 if(act==='remove')return screen('移除这件奖品？','<p class="rule">保留已有的星星和兑换记录。</p><div class="parentLinks">'+button('backSettings','取消')+button('confirmRemove','确认移除','danger')+'</div>');
 if(act==='confirmRemove')await saveGift(true);
}
async function run(fn){
 if(processing)return;
 processing=true;
 try{await fn()}catch(e){message(e.message||'操作未完成，请重新打开。')}finally{processing=false}
}
let navigating=false;
export function goTo(path){
 navigating=true;
 if(active())try{sessionStorage.setItem('lili.navigation',JSON.stringify({to:new URL(path,location.href).href,at:Date.now()}))}catch{}
 location.href=path;
}
export function initFamily(read,write,redraw){
 get=read;save=write;refresh=redraw;
 document.body.append(dlg);
 dlg.addEventListener('cancel',e=>{e.preventDefault();if(!processing)dismiss()});
 dlg.addEventListener('submit',e=>{e.preventDefault();run(()=>e.target.dataset.task==='auth'?verify():saveGift())});
 dlg.addEventListener('change',e=>{if(e.target.id==='giftFile')photo(e.target.files[0]).catch(e=>message(e.message))});
 document.addEventListener('click',e=>{
  const b=e.target.closest('button[data-family]');
  if(!b||b.disabled||recording())return;
  run(()=>action(b.dataset.family));
 });
 const stopForParent=()=>{
  if(!active()||navigating)return;
  stop();
  if(dlg.open)dlg.close();
  lock=true;privileged=false;editor=null;pendingAction=null;
  ask('unlock');
 };
 let transfer;
 try{transfer=JSON.parse(sessionStorage.getItem('lili.navigation'));sessionStorage.removeItem('lili.navigation')}catch{}
 if(active()&&!(transfer?.to===location.href&&Date.now()-transfer.at<15000))stopForParent();
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden){
   if(active())stopForParent();
   else if(dlg.open&&(auth||privileged&&!editor))dismiss();
  }
 });
 window.addEventListener('pageshow',e=>{if(e.persisted){navigating=false;stopForParent()}});
 window.addEventListener('storage',async e=>{
  if(e.key!=='lili.mode')return;
  const fresh=await latest();
  // Do not reload a second tab: it may contain an unsaved photo or voice take.
  const state=get();
  if(!fresh?.family||fresh.rev<=state.rev)return;
  state.family=fresh.family;
  if(fresh.rev===state.rev+1&&fresh.rev===parseInt(e.newValue,10))state.rev=fresh.rev;
  lock=false;
  if(dlg.open)dismiss();
  if(active())stopForParent();
  refresh();
 });
}
export function protect(act,fn){
 if(lock)return true;
 if(act==='cloud'){pendingAction=fn;stop();ask('permit');return true}
 if(!active()||!['wordAudio','saveAudio','export','download','wav','deleteBook','erase','deleteClip','deleteCourse','import','tools','leave'].includes(act))return false;
 pendingAction=fn;stop();ask('permit');return true;
}
