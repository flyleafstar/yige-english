import {focus,hasLongA} from './lessons.js';
const unique=xs=>[...new Set(xs)];
export function collect(pages){
 const list=kind=>unique(pages.filter(p=>p.kind===kind).flatMap(p=>p.selected));
 const grid=list('grid'),guide=list('guide');
 const extra=guide.filter(w=>!grid.includes(w));
 const structured=grid.length||guide.length;
 const all=unique(pages.flatMap(p=>p.selected));
 const words=(structured?[...grid,...extra]:all).slice(0,64);
 const others=unique([...all,...pages.flatMap(p=>p.others)]).filter(w=>!words.includes(w)).slice(0,100);
 const review=unique(pages.flatMap(p=>p.review));
 const labels=[];
 if(pages.length>1)labels.push('已处理 '+pages.length+' 张');
 if(grid.length)labels.push('词表 '+grid.length+' 词');
 if(extra.length)labels.push((grid.length?'拼读页另有 ':'拼读页 ')+extra.length+' 词');
 if(!structured&&words.length)labels.push('选出 '+words.length+' 个词');
 if(!words.length)labels.push('没看清练习词，请拍词表或输入单词');
 const omitted=pages.filter(p=>!p.selected.length).length;
 const tip=[omitted&&pages.length>1?omitted+' 张未选出可靠单词。':'',structured&&all.length>words.length?'正文词放在候选区。':'',words.length===64?'已到上限，剩余词可分批添加。':''].join('');
 return {words,others,review,extra,grid,tip,status:labels.join(' · ')};
}
export function plan(e){
 const all=e.words,split=e.grid?.length&&e.extra?.length;
 const main=split?all.filter(w=>!e.extra.includes(w)):[...all];
 const rest=split?all.filter(w=>e.extra.includes(w)):[];
 const out=[];
 if(main.length>8)main.sort((a,b)=>Number(hasLongA(b))-Number(hasLongA(a))||a.length-b.length);
 function add(words,kind){
  if(!words.length)return;
  const n=words.length>8?Math.ceil(words.length/4):1;
  for(let i=0;i<n;i++){
   const part=words.slice(Math.ceil(i*words.length/n),Math.ceil((i+1)*words.length/n));
   const label=e.title||kind||focus(part);
   out.push({title:label+(n>1?' · '+(i+1)+'/'+n:''),words:part,source:e.source});
  }
 }
 add(main,'');
 add(rest,'拼读页加练');
 if(e.title&&rest.length&&main.length)out.at(-1).title=e.title+' · 加练';
 return out;
}
