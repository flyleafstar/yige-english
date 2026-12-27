// ARPAbet inventory in the HuBERT CTC export. The confidence gates are
// practice heuristics, not phonetic grades or a measure of a child's ability.
export const phones='AA AE AH AO AW AY B CH D DH EH ER EY F G HH IH IY JH K L M N NG OW OY P R S SH T TH UH UW V W Y Z ZH'.split(' ');
const softWords=new Set("a an are as and at by for from has have he him his i in is it of on or our she the their there these they this to was we were with you your".split(' '));
export const tokenize=s=>s.toLowerCase().replaceAll('’',"'").match(/[a-z]+(?:'[a-z]+)*/g)||[];
export function lexicon(text,dict){
 const words=tokenize(text);
 if(!words.length||words.length>32||/\d/.test(text))return null;
 const list=[];
 for(const word of words){
  if(!Object.hasOwn(dict,word))return null;
  const options=dict[word].split(' ').map(str=>[...str].map(ch=>phones[ch.charCodeAt(0)-65]));
  // Allow common English affrication of tr/dr and intervocalic flaps.
  for(const a of [...options]){
   if(a[1]==='R'&&['T','D'].includes(a[0]))options.push([a[0]==='T'?'CH':'JH',...a.slice(1)]);
  }
  list.push({word,options});
 }
 return list;
}
const near=(a,b)=>[['AA','AO','AH'],['AE','EH'],['IH','EH'],['AH','IH'],['T','D'],['S','Z'],['AX','AH']].some(group=>group.includes(a)&&group.includes(b));
// Align the whole utterance in order. Each spelling may have several valid
// readings. Carry each word's best ending costs into the following word.
function align(entries,got){
 const m=got.length;
 let row=Array.from({length:m+1},(_,j)=>({cost:j,steps:[]}));
 for(const [i,entry] of entries.entries()){
  const merged=Array(m+1);
  for(const variant of entry.options){
   let prior=row;
   for(const [k,target] of variant.entries()){
    const next=[];
    for(let j=0;j<=m;j++){
     const h=got[j-1];
     const same=h?.ph===target;
     const sub=j?prior[j-1].cost+(same?0:near(target,h.ph)?0.48:1):Infinity;
     const drop=prior[j].cost+1,add=j?next[j-1].cost+1:Infinity;
     const cost=Math.min(sub,drop,add);
     const kind=cost===sub?same?'match':'change':cost===drop?'skip':'extra';
     const from=kind==='skip'?prior[j]:kind==='extra'?next[j-1]:prior[j-1];
     next.push({cost,prev:from,op:{i,k,target,kind,heard:kind==='skip'?null:h}});
    }
    prior=next;
   }
   for(let j=0;j<=m;j++)if(!merged[j]||prior[j].cost<merged[j].cost)merged[j]=prior[j];
  }
  row=merged;
 }
 const ops=entries.map(()=>[]);
 let end=row[m];
 while(end.op){ops[end.op.i].push(end.op);end=end.prev}
 return {ops:ops.map(s=>s.reverse()),cost:row[m].cost};
}
const unsure=()=>({kind:'unclear'});
export function assess(entries,got){
 if(!entries||!got.length||got.length>230)return unsure();
 const {ops,cost}=align(entries,got);
 const len=ops.flat().filter(x=>x.kind!=='extra').length;
 if(len<2||got.length>len*1.52+1||cost>Math.max(1,len*.38))return unsure();
 const single=entries.length===1;
 const sure=got.filter(x=>x.p>=.70).length;
 if(sure<Math.max(2,got.length*.68))return unsure();
 const candidates=[];
 let uncertain=false;
 for(const [i,part] of ops.entries()){
  const word=entries[i].word;
  const weak=!single&&softWords.has(word);
  const expected=part.filter(o=>o.kind!=='extra'),errors=expected.filter(o=>o.kind!=='match');
  const insertions=part.filter(o=>o.kind==='extra');
  const matches=expected.filter(o=>o.kind==='match'&&o.heard.p>=.72).length;
  if(insertions.length>=2)uncertain=true;
  if(!errors.length)continue;
  const missing=errors.every(o=>!o.heard)&&errors.length===expected.length;
  if(weak||expected.length<2){if(missing||single)uncertain=true;continue}
  const obvious=errors.filter(o=>o.heard&&o.heard.p>=.84&&!near(o.target,o.heard.ph));
  const hasChange=obvious.length&&matches>=1;
  // Require matched neighbours for missing words. A cut short recording
  // cannot tell us that the child skipped the beginning or ending.
  const anchor=j=>ops[j]?.some(o=>o.kind==='match'&&o.heard.p>=.8);
  const skipped=missing&&expected.length>=3&&anchor(i-1)&&anchor(i+1);
  if(skipped||hasChange||(!single&&errors.length===1&&errors[0].k===0&&!errors[0].heard&&matches>=2&&anchor(i-1)&&anchor(i+1))){
   const vowel=obvious.find(o=>['EY','OW','IY','AY','UW'].includes(o.target));
   const pick=vowel||obvious[0]||errors[0];
   candidates.push({kind:'practice',index:i,word,phone:skipped?'':pick.target,place:pick.k,missed:skipped});
  }else if(errors.length>1||!matches||single||errors.some(o=>!o.heard||!near(o.target,o.heard.ph)))uncertain=true;
 }
 if(candidates.length===1&&!uncertain)return candidates[0];
 if(candidates.length||uncertain||cost>Math.max(single?0:1,len*.17))return unsure();
 return {kind:'clear'};
}
export function consensus(a,b){
 if(a.kind!=='practice')return a;
 return b?.kind==='practice'&&['word','index','phone','place','missed'].every(k=>a[k]===b[k])?a:unsure();
}
