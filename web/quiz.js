import {question} from './journey.js';
import {play,stop,pronounce,guide} from './sound.js';
import {icons} from './icons.js';

export function runQuiz(k,title,session){
 const {words,missed,assisted,voice,save,finish,exit}=session;
 const listen=k===1,dlg=document.createElement('dialog');
 const get=s=>dlg.querySelector(s);
 let i=session.i,q,solved=false,busy=false,completed=false;
 dlg.className='keyLesson tripQuiz';
 dlg.setAttribute('aria-label',title);
 document.body.append(dlg);
 function say(hint){
  const w=words[i],el=get('.promptSound');
  play([hint&&voice?guide(hint):null,pronounce(w)],el).then(ok=>{
   if(ok===false&&el.isConnected&&!solved&&!get('.sounding')&&!document.hidden){
    get('.quizStatus').textContent='没有听清？点喇叭重听，或点提示看单词。';
   }
  });
 }
 function draw(){
  q=question(words[i],words,k);solved=false;
  dlg.innerHTML=`<header><h2>${title}</h2><button class="round" data-quiz="exit" aria-label="稍后再练">×</button></header>
  <section><div class="row spread"><strong>第 ${i+1} / ${words.length} 题</strong><button class="textBtn" data-quiz="hint">看提示</button></div>
  <progress max="${words.length}" value="${i}"></progress>
  <div class="quizFocus"><button aria-label="再听一遍" class="promptSound" data-quiz="say"><svg viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="2" stroke-linecap="round">${icons['volume-2']}</svg></button>
  ${listen?'<img src="art/phones.webp" alt="">':`<div class="trainWord" lang="en" style="--len:${words[i].length}">${q.before}<span>?</span>${q.after}</div>`}</div>
  <div class="quizStatus" role="status">${listen?'点一点，刚才听到哪个词？':'哪块积木能帮小火车开动？'}</div>
  <div class="quizChoices">${q.choices.map((s,j)=>`<button data-quiz="choose" data-n="${j}" lang="en">${s}</button>`).join('')}</div>
  <button class="primary full" data-quiz="next" disabled>${i===words.length-1?'完成练习':'下一题'}</button></section>`;
 }
 dlg.oncancel=e=>{if(busy)e.preventDefault()};
 dlg.onclose=()=>{dlg.remove();if(!completed){stop();exit()}};
 dlg.onclick=async e=>{
  const b=e.target.closest('[data-quiz]');
  if(!b||b.disabled||busy)return;
  const act=b.dataset.quiz,w=words[i],status=get('.quizStatus');
  if(act==='exit')return dlg.close();
  if(act==='say')return say();
  busy=true;
  try{
   if(act==='next'&&solved){
    if(i+1<words.length){
     await save(i+1);i++;draw();say();
    }else{
     stop();await finish();completed=true;dlg.close();
    }
   }else if(!solved&&act==='hint'){
    if(!assisted.includes(w)){assisted.push(w);await save(i)}
    status.textContent='听一听，找一找　'+w; say();
   }else if(!solved&&act==='choose'){
    if(q.choices[+b.dataset.n]===q.answer){
     solved=true;b.classList.add('correctChoice');
     dlg.querySelectorAll('.quizChoices button, [data-quiz=hint]').forEach(x=>x.disabled=true);
     if(!listen)get('.trainWord span').textContent=q.answer;
     status.textContent='答对啦！　'+w;
     get('progress').value=i+1;get('[data-quiz=next]').disabled=false;say();
    }else{
     if(!missed.includes(w)){missed.push(w);await save(i)}
     b.disabled=true;b.classList.add('tryChoice');
     status.textContent='再听一次，换一个试试。';say('routeAgain');
    }
   }
  }catch(err){status.textContent=err.message}
  finally{busy=false}
 };
 draw();dlg.showModal();say(listen?'routeListen':'routeFill');
}
