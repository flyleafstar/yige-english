import {team,blend as regular,single,initialTh,endEir,longEa,spellAi} from './longA.js';
export const hasLongA=w=>team.has(w)||single.has(w);
export const isTarget=(w,b)=>team.has(w)?/^(ai|ay|ey)$/.test(b):single.has(w)&&b==='a';
export const blendable=w=>simple(w)||regular.has(w);
// Only these short vowels use the basic letter sounds. The spelling game also works for words outside the list.
export const groups = {
 a:'cat hat map bag bat can mat cap tap rat man pan jam fan dad sad mad van ham ram bad tag rag lap gap nap zap cab lab pad wag yak wax sat pat dam ran tan fat gas had at am an',
 e:'pen bed hen red leg ten pet net jet wet vet get let set den men yes web peg beg fed met bet keg hem pep',
 i:'pig pin lip six sit hit big dig win wig fin bin tin kid lid did hid bit kit fit pit rip zip tip dip mix fix bib sip hip him dim rim nit it in',
 o:'dog fox hot pot box top log hop mop cot dot pop rod job fog jog nod not lot cob sob bob cop pod rot rob on ox',
 u:'sun cup bus bug run nut hut mud rug tub bun fun cut gum pup jug mug cub hug rub tug bud up us'
};
for(const k in groups) groups[k]=[...new Set(groups[k].toLowerCase().split(' ').filter(w=>w.length<=3))];
export const vocab = Object.values(groups).flat();
export const blends = {
 sh:'ship shop shed shell fish dish wish cash shut mash brush shark shoe sheep',
 ch:'chip chin chop chat chick rich much lunch chair cheese beach',
 ck:'duck rock neck sock kick back pack pick black clock lock',
 ee:'see tree green feet bee seed meet keep sleep three sweet sheep teeth',
 ai:'rain train snail pain tail sail mail wait aim paint',
 oa:'boat goat coat road soap toad',
 th:'thin thick three thumb moth bath tooth teeth',
 oo:'moon food room zoo spoon boot pool cool school',
 ng:'ring sing king wing long song bang',
};
for(const k in blends)blends[k]=blends[k].split(' ');
export const extra=[...new Set(Object.values(blends).flat().concat('apple orange banana cake name kite like bike home rose nose book cat dog ball car star bird blue pink brown yellow white black one two four five seven eight nine ten hat ant egg desk sand frog milk hand clap drum nest bell grass sock cat rabbit bear lion tiger monkey panda mango peach mouse house jump play read happy run red sit boy girl toy'.split(' ')))];
export const models=[...new Set([...vocab,...extra])];
export const defaults=Object.entries(groups).map(([v,words])=>({id:'short-'+v,title:'短元音 '+v,words:words.slice(0,4),builtIn:true}));
export const simple=w=>vocab.includes(w);
export function focus(words){
  for(const [v,g] of Object.entries(groups))if(words.length && words.every(w=>g.includes(w)))return '短元音 '+v;
  for(const [v,g] of Object.entries(blends))if(words.length && words.every(w=>g.includes(w)))return '字母组合 '+v;
  if(words.length&&words.every(hasLongA))return '长元音 a';
  return words.length && words.every(simple)?'短元音混合练习':'我的拼读课';
}
const spellings=new Map(Object.entries({
 singing:'s i ng i ng',clapping:'c l a pp i ng',waving:'w a v i ng',listening:'l i s t e n i ng',
 stretching:'s t r e tch i ng',read:'r ea d',water:'w a t er',birds:'b ir d s',happy:'h a pp y',
 slowly:'s l ow l y',short:'sh or t',fork:'f or k',low:'l ow',tall:'t a ll',busy:'b u s y',
 crocodile:'c r o c o d i l e',myself:'m y s e l f'
}));
export function units(w){
 if(spellings.has(w))return spellings.get(w).split(' ');
 if(simple(w))return [...w];
 // A grapheme may contain two letters. Do not guess the sound of a new word.
 const keys=Object.keys(blends).filter(k=>blends[k].includes(w));
 if(initialTh.has(w))keys.push('^th');
 if(endEir.has(w))keys.push('eir$');
 if(longEa.has(w))keys.push('ea');
 if(spellAi.has(w))keys.push('ai');
 if(team.has(w))keys.push('ai','ay','ey');
 if(hasLongA(w)&&w.endsWith('ing'))keys.push('ng');
 return keys.length ? w.match(new RegExp(keys.join('|')+'|.','g')) : [...w];
}
export function tokens(text){
 return [...new Set((text.toLowerCase().match(/[a-z]+(?:['’\-][a-z]+)*/g)||[]).filter(w=>/^[a-z]{2,12}$/.test(w)))];
}
export const shuffle=a=>{
 const b=[...a];
 for(let i=b.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[b[i],b[j]]=[b[j],b[i]]}
 return b;
}
export function options(word,words){
 const others=shuffle(words.filter(w=>w!==word));
 const near=vocab.filter(w=>w!==word && w.slice(1)===word.slice(1));
 const available=[...new Set([...others,...shuffle(near),'sun','dog','bed'].filter(w=>w!==word))];
 return shuffle([word,...available.slice(0,2)]);
}
export function dateKey(date=new Date()){
 const d=new Date(date.getTime()-date.getTimezoneOffset()*60000);
 return d.toISOString().slice(0,10);
}
export function week(date=new Date()){
 const start=new Date(date.getFullYear(),date.getMonth(), date.getDate()-(date.getDay()+6)%7);
 return Array.from({length:7},(_,n)=>dateKey(new Date(start.getFullYear(),start.getMonth(),start.getDate()+n)));
}
export const stickers=['金色橡果','探险指南针','蘑菇小屋','露营帐篷','蓝蝴蝶','暖暖营灯','藏宝图','森林背包','星星奖杯'];
export const stages=[
 {title:'听音选词',sub:'听一听，找单词',art:'phones',ask:'你听到了哪个单词？'},
 {title:'拼读积木',sub:'拼一拼，连成词',art:'blocks',ask:'按顺序点积木，拼出单词'},
 {title:'跟读录音',sub:'读一读，听自己',art:'mic',ask:'听一遍，轮到你啦！'}
];
