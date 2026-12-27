import {stories,attribution} from './stories.js';
import {findStory,storyId,artPath} from './story-data.js';
import {stop,play,storyVoice} from './sound.js';
import {shuffle} from './lessons.js';
import {icons} from './icons.js';
const plans={
 '0008':{name:'听音做动作',hook:'听到 clapping 就拍拍手，听到 waving 就挥挥手。你能跟上几个动作？',cover:3,pages:[3,2,4,1],palette:'#fce7bd',ink:'#85451d'},
 '0327':{name:'数数小动物',hook:'水塘边来了好多动物！听清楚英文里的数字，帮它们点点名。',cover:2,pages:[2,1,5],palette:'#def1e3',ink:'#246044'},
 '0156':{name:'找到小鳄鱼',hook:'水里露出一双大眼睛。小鳄鱼藏在哪儿？听听它下一秒会做什么。',cover:3,pages:[1,3,4],palette:'#dff2f6',ink:'#155f71'},
 '0087':{name:'找找家里人',hook:'小读者想找个人听故事。谁在忙，谁睡着了？一起去房间里找一找。',cover:1,pages:[3,5,7],palette:'#fae4dd',ink:'#803c32'},
 '0001':{name:'比比长和短',hook:'高个子先生遇到了小麻烦。听听哪里太短、哪里太低，找出他换的新东西。',cover:8,pages:[3,7,4,8],palette:'#e7e6fc',ink:'#514581'}
};
const glyph=(n,d=20)=>`<svg aria-hidden="true" width="${d}" height="${d}" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.2">${icons[n]}</svg>`;
const pic=(c,p)=>`<img src="${artPath(c,p)}" alt="">`;
const theme=c=>`style="--tint:${plans[c].palette};--tone:${plans[c].ink}"`;
let chosen=findStory(new URL(location.href).searchParams.get('library'))?.code||stories[0].code;
export function chooseStory(code){if(findStory(code)){
 chosen=code;
 const u=new URL(location.href);u.searchParams.set('library',code);history.replaceState(null,'',u);
}}
export function snippet(lang,btn){
 if(btn.classList.contains('sounding'))return stop();
 const p=plans[chosen].cover;
 return play([storyVoice(chosen,p,0,lang)],btn);
}
export function shortcut(){
 return `<button class="libraryLink" data-do="nav" data-v="books"><span>${stories.slice(0,3).map(s=>pic(s.code,plans[s.code].cover)).join('')}</span>
 <span><b>双语绘本馆</b><small>真人讲故事 · 听音闯关 · 逐句跟读</small></span>${glyph('arrow-right',24)}</button>`;
}
export function library(state){
 const meta=findStory(chosen),c=chosen,{name,hook,cover}=plans[c];
 const saved=state.books?.find(b=>b.id===storyId(c));
 const total=meta.pages.flat().length,n=saved?.pages.flatMap(p=>p.lines).filter(l=>l.take).length||0;
 return `<section class="storyCollection" aria-label="双语绘本馆">
 <div class="heading"><h1>双语绘本馆</h1><button data-do="studio" class="quiet">${glyph('settings-2',18)}声音设置</button></div>
 <article class="storySpot" ${theme(c)}>
 <div class="illustration s${c}">${c==='0008'?[2,3,4].map(p=>pic(c,p)).join(''):pic(c,cover)}</div>
 <div class="spotText">
 <div class="storyTag">${glyph('headphones',17)}真人双语 <span>·</span> ${meta.pages.length} 页 <span>·</span> ${n?'已录 '+n+' / ':''}${total} 句</div>
 <h2>${meta.name}</h2><strong lang="en">${meta.title}</strong>
 <p>${hook}</p>
 <div class="auditions">${['en','zh'].map(l=>`<button data-do="snippet" data-v="${l}">${glyph('volume-2',18)}${l==='en'?'听英文':'听中文'}</button>`).join('')}</div>
 <div class="spotActions"><button class="primary" data-do="story" data-v="${c}">${glyph('book-open')}${n&&n<total?'继续跟读':n?'打开绘本':'开始跟读'}</button>
 <button class="outline" data-do="fun" data-v="${c}">${glyph('play',18)}${name}</button></div>
 </div></article>
 <div class="storyRow">${stories.map(s=>`<button data-do="feature" data-v="${s.code}" ${theme(s.code)} aria-pressed="${s.code===c}">
 <span>${pic(s.code,plans[s.code].cover)}</span><b>${s.name}</b><small>${plans[s.code].name}</small></button>`).join('')}</div>
 <details class="storyCredit"><summary>绘本来源与配音 · CC BY 3.0</summary><p>本书作者 ${meta.author}，插画 ${meta.artist}，中文翻译 dohliam。英文朗读 Darshan Soni，普通话朗读 Zhuo Sun。我们按句切分录音，调整停顿和音量，加入了练习。</p><pre></pre></details></section>`;
}
export function credits(){
 const el=document.querySelector('.storyCredit pre');if(el)el.textContent=attribution;
}
export function challenge(c,award){
 const meta=findStory(c),plan=plans[c];
 if(!meta||!plan)return;
 const questions=shuffle([...plan.pages]);
 const dialog=document.createElement('dialog');
 dialog.className='storyGame';dialog.setAttribute('aria-label',plan.name);
 const get=s=>dialog.querySelector(s);
 let k=0,solved=false,turn=0;
 const isCounting=c==='0327';
 const num=p=>({1:1,2:2,5:7})[p];
 const index=p=>c==='0156'&&p===3?1:0;
 const line=()=>meta.pages[questions[k]-1][index(questions[k])];
 function hear(lang){
  const p=questions[k],id=++turn;
  play([storyVoice(c,p,index(p),lang)],get('[data-fun='+lang+']')).then(ok=>{
   if(!ok&&turn===id&&dialog.open)get('[role=status]').textContent=line().en;
  });
 }
 function render(){
  solved=false;
  const p=questions[k];
  const others=c==='0001'?[p>5?p-5:p+5]:shuffle(plan.pages.filter(x=>x!==p)).slice(0,2);
  const opts=shuffle([p,...others]);
  dialog.innerHTML=`<header><h2>${plan.name}</h2><button data-fun="close" class="round" aria-label="关闭挑战">×</button></header>
   <section><div class="storyMeter">${questions.map((_,i)=>`<i class="${i<=k?'lit':''}"></i>`).join('')}</div>
   <h3>${isCounting?'听一听，有几只动物？':c==='0008'?'听动作，点对图片再做一做！':'哪幅图和你听到的一样？'}</h3>
   <div class="funReplay"><button class="soft" data-fun="en">${glyph('volume-2')}再听一次</button><button class="quiet" data-fun="zh">中文提示</button></div>
   ${isCounting?`<div class="countArt">${pic(c,p)}</div>`:''}
   <div class="sceneOptions">${opts.map((o,i)=>`<button data-option="${o}" aria-label="${isCounting?num(o):'图片 '+(i+1)}">${isCounting?num(o):pic(c,o)}</button>`).join('')}</div>
   <p role="status">第 ${k+1} / ${questions.length} 题 · 每本每天可得 1 颗星</p>
   <button data-fun="next" class="primary" hidden>${k+1===questions.length?'完成挑战':'下一题'}${glyph('arrow-right',18)}</button></section>`;
  hear('en');
 }
 dialog.onclick=async e=>{
  const b=e.target.closest('button');if(!b||b.disabled)return;
  const a=b.dataset.fun;
  if(a==='close')return dialog.close();
  if(a==='en'||a==='zh'){
   if(a==='zh')get('[role=status]').textContent=line().zh;
   return hear(a);
  }
  if(a==='next'&&solved){
   turn++;stop();
   if(k+1<questions.length){k++;return render()}
   b.disabled=true;
   try{
    const fresh=await award();
    dialog.innerHTML=`<section class="challengeWin"><img src="art/sticker8.webp" alt="">
     <h2>${questions.length} 题都答对啦！</h2><p>${fresh?'今天的挑战星星 +1':'今天这本书的挑战星星已经领过啦。'}</p>
     <button data-fun="close" class="primary">回到绘本馆</button></section>`;
   }catch(err){get('[role=status]').textContent=err.message;b.disabled=false}
   return;
  }
  if(solved||!b.dataset.option)return;
  if(+b.dataset.option!==questions[k]){
   b.disabled=true;get('[role=status]').textContent='再听一遍，换一个试试。';return hear('en');
  }
  solved=true;b.classList.add('match');
  get('[role=status]').textContent=line().en+' '+line().zh;
  get('[data-fun=next]').hidden=false;
  hear('en');
 };
 dialog.onclose=()=>{turn++;stop();dialog.remove()};
 document.body.append(dialog);dialog.showModal();render();
}
