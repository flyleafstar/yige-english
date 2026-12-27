import {featured,storyFor} from './story-data.js';
import {blendable,hasLongA,isTarget,units,shuffle,simple} from './lessons.js';
import {blend,unitSound,pronounce,play,stop,guide} from './sound.js';
import {bookLines} from './store.js';
const weak=new Set('the this that these those their they what who when why where with from some into you which would could should can are for she his her him there and has had not was were did does have will may but all our your them too than each its then our his get gets got'.split(' '));
// Favor decodable, recurring words over function words. Never invent an OCR word.
export function keywords(book){
 const counts=new Map();
 for(const line of bookLines(book)){
  for(const w of line.text.toLowerCase().match(/[a-z]+(?:['’\-][a-z]+)*/g)||[]){
   if(!/^[a-z]{2,12}$/.test(w))continue;
   counts.set(w,(counts.get(w)||0)+1);
  }
 }
 if(storyFor(book)){
  const selected=featured[book.originStory].filter(w=>counts.has(w));
  if(selected.length)return selected;
 }
 const all=[...counts.keys()],strong=all.filter(w=>!weak.has(w));
 const score=w=>20*Number(blendable(w))+8*Number(hasLongA(w))+3*Number(units(w).some(g=>g.length>1))+Math.min(6,counts.get(w))*2-w.length/4;
 return (strong.length?strong:all).sort((a,b)=>score(b)-score(a)).slice(0,5);
}
export function beginWords(book,finish,session){
 const words=session?.words||keywords(book);
 if(!words.length)throw Error('还没有可拼读的英文单词，先检查一下文字吧。');
 const d=document.createElement('dialog');
 d.setAttribute('aria-label','绘本关键词拼读');d.className='keyLesson';document.body.append(d);
 const get=s=>d.querySelector(s);
 let i=session?.i||0,tiles=[],bits=[],used=[],won=false,busy=false,completed=false;
 const hear=(start=false)=>{
  const w=words[i];
  play([start&&session?.voice?guide("routeWords"):null,...blend(w,k=>{
   if(!d.open||words[i]!==w)return;
   d.querySelectorAll('.keyParts button').forEach((b,j)=>b.classList.toggle('litKey',k===j));
  })],get('[data-keyword=blend]'));
 };
 function draw(){
  const w=words[i];bits=units(w);tiles=shuffle(bits);used=[];won=false;
  if(tiles.join('')===w&&tiles.length>1)tiles.push(tiles.shift());
  const can=blendable(w)||hasLongA(w);
  d.innerHTML=`<header><h2>绘本关键词</h2><button class="round" data-keyword="quit" aria-label="关闭">×</button></header>
  <section><div class="row spread"><b>第 ${i+1} / ${words.length} 个词</b><small>${session?.repeat?'这一站已领星':'拼完这轮得 1 颗星'}</small></div>
  <div class="keyParts" style="--size:${w.length}">${bits.map((g,j)=>`<button data-keyword="part" data-n="${j}" class="${isTarget(w,g)||simple(w)&&/[aeiou]/.test(g)?'focusKey':''}" aria-label="听${unitSound(w,g)?'音块 '+g:'整词 '+w}">${g}</button>`).join('')}</div>
  <div class="row center">${can?`<button class="soft" data-keyword="blend">${blendable(w)?'慢慢拼读':'听重点音'}</button>`:''}<button class="outline" data-keyword="whole">听整词</button></div>
  <p class="keyPrompt" role="status">按照顺序，点积木拼出单词</p>
  <div class="keyTiles">${tiles.map((g,j)=>`<button data-keyword="tile" data-n="${j}">${g}</button>`).join('')}</div>
  <button class="primary full" data-keyword="next" disabled>${i===words.length-1?(session?'完成练习':'领取星星，跟读绘本'):'下一个词'}</button>
  <button class="textBtn" data-keyword="quit">先读绘本</button></section>`;
 }
 d.oncancel=e=>{if(busy)e.preventDefault()};
 d.onclose=()=>{d.remove();if(!completed){stop();session?.exit()}};
 d.onclick=async e=>{
  const b=e.target.closest('[data-keyword]');if(!b||busy||b.disabled)return;
  const k=b.dataset.keyword,j=Number(b.dataset.n),w=words[i],prompt=get('.keyPrompt');
  if(k==='quit')return d.close();
  if(k==='blend')return hear();
  if(k==='whole'||k==='part')return play([k==='part'&&unitSound(w,bits[j])||pronounce(w)],b);
  if(k==='tile'){
   if(won)return;
   const piece=tiles[j];
   if(piece!==bits[used.length]){
    prompt.textContent='再找找，下一个是 '+bits[used.length];
    if(session&&!session.missed.includes(w)){
     busy=true;session.missed.push(w);
     try{await session.save(i)}catch(err){prompt.textContent=err.message}finally{busy=false}
    }
    return;
   }
   d.querySelectorAll('.keyParts button')[used.length].classList.add('gotKey');
   used.push(j);b.disabled=true;
   won=used.length===bits.length;
   if(won){prompt.textContent='拼对啦！  '+w;get('[data-keyword=next]').disabled=false;play([pronounce(w)])}
   else{prompt.textContent=bits.slice(0,used.length).join('  ·  ')+'  …';play([unitSound(w,piece)])}
  }
  if(k==='next'&&won){
   busy=true;
   try{
    if(i<words.length-1){await session?.save(i+1);i++;draw();hear();return}
    stop();await finish();completed=true;d.close();
   }catch(err){prompt.textContent=err.message}finally{busy=false}
  }
 };
 draw();d.showModal();hear(true);
}
