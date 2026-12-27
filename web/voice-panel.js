import {hasTakes,guide,example,storyVoice,play,stop} from './sound.js';
import {prefs,devices,remember} from './voices.js';
import {icons} from './icons.js';
const speaker=`<svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="2.2">${icons['volume-2']}</svg>`;
export function studio(enabled,onCommit,sample){
 stop();
 const panel=document.createElement('dialog'),draft={...prefs};
 panel.className='speechStudio';
 panel.setAttribute('aria-label','声音设置');
 const get=s=>panel.querySelector(s);
 panel.innerHTML=`<header><h2>声音设置</h2><button class="round" data-close aria-label="取消">×</button></header>
 <section>
 <div class="studioSample"><img src="audio/stories/0008/3.jpg" alt=""><div>
 <h3>听听真人讲绘本</h3><small>5 本双语绘本保留原配音</small>
 <div class="row"><button data-test="read">${speaker}英文</button><button data-test="translate">${speaker}中文</button></div>
 </div></div>
 <h3>英文示范语速</h3>
 <div class="voiceRates">${[[.78,'慢速'],[.9,'稍慢'],[1,'原速']].map(([v,t])=>`<button data-rate="${v}" aria-pressed="${draft.pace===v}">${t} ${v}×</button>`).join('')}</div>
 <label class="voiceCheck"><input type="checkbox" id="twice" ${draft.repeat===2?'checked':''}>点「听示范」时，自动读两遍</label>
 <h3>配套课、拍照课与中文引导</h3>
 ${['en','zh'].map(lang=>`<div class="voiceSelect"><label for="sound-${lang}">${lang==='zh'?'中文':'英文'}</label><select id="sound-${lang}"></select><button class="soft" data-test="${lang}">${speaker}试听</button></div>`).join('')}
 <label class="voiceCheck"><input type="checkbox" id="guideEnabled" ${enabled?'checked':''}>闯关时播放中文提示</label>
 <small class="voiceStatus" role="status"></small>
 <button class="primary" data-save>保存设置</button></section>`;
 document.body.append(panel);
 const status=get('.voiceStatus');
 function fill(){
  for(const lang of ['zh','en']){
   const select=get('#sound-'+lang),list=devices(lang);
   select.replaceChildren(new Option(lang==='zh'?'自动 · 温和男声':'自动 · 优先美式示范','auto'));
   if(lang==='zh'){
    select.add(new Option('清亮女声','light'));
    select.add(new Option('原版中文','pack'));
   }else{
    select.add(new Option('英式女声 · 配套课','british'));
    select.add(new Option('美式女声 · 配套课','american'));
    select.add(new Option('原课示范','pack'));
   }
   for(const v of list)select.add(new Option(v.name+' · '+v.lang,v.voiceURI));
   select.value=draft[lang];if(select.selectedIndex<0)select.selectedIndex=0;
   select.onchange=()=>{draft[lang]=select.value;preview(lang,get('[data-test='+lang+']'))};
  }
  status.textContent=sample&&!hasTakes(sample.text)?'这句话没有配套音色。可选设备上的英文声音，或使用原课示范。':'配套课可换英美音色。新拍的书使用设备上的英文声音。孩子的录音保持原声。';
 }
 let serial=0;
 async function preview(kind,button){
  const ticket=++serial;
  const unsupported=kind==='en'&&sample&&!hasTakes(sample.text)&&['american','british'].includes(draft.en);
  const item=kind==='en'?(sample&&!unsupported?sample:example('It is a sunny day.','camp/0.mp3')):kind==='zh'?guide('routeWords'):storyVoice('0008',3,0,kind==='read'?'en':'zh');
  status.textContent=kind==='en'?'正在试听英文示范…':kind==='zh'?'正在试听中文提示…':'I am clapping.  我在拍手。';
  const ok=await play([{...item,settings:{...draft}}],button);
  if(ticket===serial)status.textContent=ok&&unsupported?'刚才用露营课试听。这本书没有英美配套音色。':ok?'喜欢这个声音和语速，就点保存设置。':'暂时无法播放，请换个声音再试。';
 }
 fill();window.speechSynthesis?.addEventListener('voiceschanged',fill);
 panel.onclose=()=>{serial++;stop();window.speechSynthesis?.removeEventListener('voiceschanged',fill);panel.remove()};
 panel.onclick=async e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.hasAttribute('data-close'))return panel.close();
  if(b.dataset.test)return preview(b.dataset.test,b);
  if(b.dataset.rate){
   draft.pace=+b.dataset.rate;
   for(const btn of panel.querySelectorAll('[data-rate]'))btn.setAttribute('aria-pressed',String(btn===b));
   return preview('read',get('[data-test=read]'));
  }
  if(b.hasAttribute('data-save')){
   b.disabled=true;
   try{
    draft.repeat=get('#twice').checked?2:1;
    for(const lang of ['zh','en'])draft[lang]=get('#sound-'+lang).value;
    await onCommit(get('#guideEnabled').checked);
    remember(draft);panel.close();
   }catch(err){b.disabled=false;status.textContent=err.message}
  }
 };
 panel.showModal();
}
