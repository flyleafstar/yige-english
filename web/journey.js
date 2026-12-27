import {dateKey,units,hasLongA,groups,blends,simple,tokens,options,shuffle} from './lessons.js';
import {bookLines} from './store.js';
import {keywords} from './keywords.js';

export const stations=[
 ['拼读关键词','拼单词','blocks','routeWords'],
 ['听音找单词','听一听','phones','routeListen'],
 ['故事开场','开口读','mic','routeRead'],
 ['接着读故事','接着读','sticker3','routeRead'],
 ['单词小火车','补音块','sticker1','routeFill'],
 ['读到最后一页','读结尾','sticker5','routeRead'],
 ['我的有声书','听整本','sticker8','routePlay']
];
export const readingSteps=[2,3,5];
const unique=a=>[...new Set(a)];
export function selectedBook(state){
 const books=state.books||[];
 let id;try{id=localStorage.getItem('lili.lastBook')}catch{}
 return books.find(b=>b.id===id)||books[0];
}
export function pathFor(state,book){
 const prior=state.paths?.find(p=>p.id===book.id);
 if(prior)return prior;
 const lines=bookLines(book),indices=lines.map((_,i)=>i);
 const remaining=indices.filter(i=>!lines[i].take);
 const pending=remaining.length?remaining:indices;
 const parts=readingSteps.map((_,k)=>{
  const list=pending.slice(Math.ceil(k*pending.length/3),Math.ceil((k+1)*pending.length/3));
  return list.length?list:[pending.at(-1)];
 });
 return {id:book.id,start:dateKey(),parts,log:[],drafts:[]};
}
export function storePath(state,plan){
 return [plan,...(state.paths||[]).filter(p=>p.id!==plan.id)];
}
export function targets(plan,k,book){
 return k===6?bookLines(book).map((_,i)=>i):plan.parts[readingSteps.indexOf(k)]||[];
}
export function nextStep(plan){
 return stations.findIndex((_,k)=>!plan.log.some(l=>l.k===k));
}
export function dateFor(plan,k){
 const [y,m,d]=plan.start.split('-').map(Number);
 return dateKey(new Date(y,m-1,d+k));
}
export function planDays(s){
 return (s.paths||[]).flatMap(p=>p.log.map(row=>row.day));
}
export function reviewList(plan){
 const need=new Set();
 for(const {words=[],missed=[],assisted=[]} of plan.log){
  for(const w of words)if(missed.includes(w)||assisted.includes(w))need.add(w);else need.delete(w);
 }
 return [...need];
}
const pattern=w=>{
 if(hasLongA(w))return 'longA';
 if(simple(w))return Object.keys(groups).find(g=>groups[g].includes(w));
 return Object.keys(blends).find(g=>blends[g].includes(w));
};
export function quizWords(book,plan,k){
 const keys=keywords(book),miss=reviewList(plan);
 if(k===0)return keys;
 if(k===7)return miss.length?miss:keys;
 const familiar=unique([...miss,...keys]);
 if(k!==4)return familiar.slice(0,5);
 const seen=new Set(bookLines(book).flatMap(l=>tokens(l.text)));
 const choices=unique(familiar.flatMap(w=>{
  const key=pattern(w);
  return key==='longA'?['rain','mail','play','tail','wait','hay','sail','day','train','say']:groups[key]||blends[key]||[];
 })).filter(w=>!seen.has(w)&&!familiar.includes(w)).slice(0,2);
 return [...familiar.slice(0,5-choices.length),...choices];
}
export function question(w,words,k){
 if(k===1)return {answer:w,choices:options(w,words)};
 const chunks=units(w);
 const target=chunks.findIndex(s=>/^(ai|ay|ey|ee|ea|oa|oo)$/.test(s));
 const vowel=chunks.findIndex(s=>/^[aeiou]$/.test(s));
 const i=target>=0?target:vowel>=0?vowel:Math.floor(chunks.length/2);
 const answer=chunks[i],pool=answer.length>1?['ai','ee','oo','oa','ch','sh']:vowel>=0?['a','e','i','o','u']:['m','p','s','b'];
 const before=chunks.slice(0,i).join(''),after=chunks.slice(i+1).join('');
 return {answer,before,after,choices:shuffle([answer,...shuffle(pool.filter(x=>x!==answer)).slice(0,2)])};
}
export function stationData(book,plan,k){
 const [name,short,art,guide]=stations[k]||['错词再练','再练习','blocks','routeFill'];
 const lines=bookLines(book),indices=targets(plan,k,book),left=indices.filter(i=>!lines[i].take);
 const words=indices.length?[]:plan.drafts.find(d=>d.k===k)?.words||quizWords(book,plan,k);
 const replay=indices.length&&!left.length;
 const items=left.length||indices.length||words.length;
 const title=left.length?'录下 '+items+' 句话':k===6?name:replay?'听听我读的故事':name;
 const mins=Math.max(1,Math.ceil(items*(left.length ? .45 : replay ? .12 : .48)));
 return {k,art,title,name,short,guide:replay?'routePlay':left.length?'routeRead':guide,words,mins,indices,left,
  start:left.length?'开始跟读':replay?'开始回听':k===0?'开始拼读':k===1?'开始听音':'开始挑战'};
}
export function completePath(path,k,stats={},day=dateKey()){
 const already=path.log.some(r=>r.k===k);
 const log=[...path.log,{...stats,k,day}];
 return {...path,log,drafts:path.drafts.filter(r=>r.k!==k),award:!already&&k<7};
}
export function awardKey(path,k){return 'trip:'+path.id+':'+path.start+':'+k}
export function snapshot(path){
 const completed=unique(path.log.filter(r=>r.k<7).map(r=>r.k));
 const first=completed.map(k=>path.log.find(r=>r.k===k));
 const questions=first.filter(r=>[1,4].includes(r.k)).flatMap(r=>(r.words||[]).map(w=>!r.missed.includes(w)&&!r.assisted.includes(w)));
 return {completed,days:unique(path.log.map(r=>r.day)),attempts:questions.length,right:questions.filter(Boolean).length,
   trouble:reviewList(path),practiced:unique(path.log.flatMap(r=>r.words||[]))};
}
