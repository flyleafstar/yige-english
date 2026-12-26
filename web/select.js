// Use Tesseract line membership and geometry. No expected word list is used.
const distinct=xs=>[...new Set(xs)];
const median=xs=>xs.sort((a,b)=>a-b)[Math.floor(xs.length/2)]||0;
function positioned(tsv){
 const items=[],sizes=new Map();
 for(const line of tsv.split('\n')){
  const cols=line.split('\t');
  if(cols[0]!=='5')continue;
  const key=cols.slice(1,5).join('/');
  const [x,y,w,h,conf]=cols.slice(6,11).map(Number);
  const word=cols[11].toLowerCase().replace(/^[^a-z]+|[^a-z]+$/g,'');
  if(!/^[a-z]{1,12}$/.test(word))continue;
  items.push({word,key,x:x+w/2,y:y+h/2,h,conf});
  sizes.set(key,(sizes.get(key)||0)+1);
 }
 items.forEach(t=>t.single=sizes.get(t.key)===1);
 return items;
}
function rows(items,delta){
 const out=[];
 for(const item of [...items].sort((a,b)=>a.y-b.y)){
  let row=out.at(-1);
  if(!row||item.y-row[0].y>delta){row=[];out.push(row)}
  row.push(item);
 }
 return out.map(row=>row.sort((a,b)=>a.x-b.x));
}
function grid(items,scale){
 const single=items.filter(i=>i.single&&i.word.length>1&&i.h>scale*.014);
 const verified=single.filter(i=>i.conf>74);
 // Require repeated column positions as well as horizontal peers.
 const dx=scale*.046;
 const columns=verified.filter(i=>verified.filter(j=>Math.abs(j.x-i.x)<dx).length>=3);
 if(columns.length<5)return [];
 const height=median(columns.map(i=>i.h));
 const aligned=single.filter(i=>i.h>height*.53&&i.h<height*1.65&&i.conf>15&&columns.some(j=>Math.abs(j.x-i.x)<dx));
 const lines=rows(aligned,height*.72).filter(row=>row.length>=2&&row.at(-1).x-row[0].x>scale*.13&&row.some(i=>i.conf>78));
 return lines.length>=3?lines.flat():[];
}
const skip=new Set('repeat the for this that with all some their they there each then from about but she her his not and are who when was where what into you your our too much have has can will would been them which how very also its off onto out tip match draw write listen find sound sounds example read letter letters circle word words name unit page lesson phonics look'.split(' '));
const ok=t=>t.word.length>1&&t.conf>76;
export function classify(result,scale){
 const items=positioned(result.tsv),cells=grid(items,scale);
 const confident=items.filter(ok);
 const text=result.text.replace(/\s+/g,' ');
 const guide=/\b(tricky|high.frequency|say the sounds|phonemes?|sounds? out|sound out)\b/i.test(text);
 if(cells.length)return {kind:'grid',cells,items};
 if(guide)return {kind:'guide',items};
 if(confident.filter(t=>t.word.length>=3).length<1)return {kind:'unclear',items};
 if(confident.filter(t=>!t.single).length<5)return {kind:'short',items};
 return {kind:'text',items};
}
export function select(page,alternate,scale){
 const {kind,items,cells}=page;
 let picked=[],check=[],source=items;
 if(kind==='grid'){
  picked=cells;
  check=cells.filter(t=>t.conf<65);
 }else if(kind==='guide'){
  const all=alternate?positioned(alternate.tsv):items;
  const body=median(all.filter(t=>ok(t)&&!t.single).map(t=>t.h));
  const focus=all.filter(t=>ok(t)&&t.single&&items.some(i=>i.word===t.word&&i.single)&&t.h>body*1.45&&t.word.length>=3);
  // In phonics charts small isolated examples sit in rows just below grapheme labels.
  const labels=all.filter(t=>t.single&&t.word.length<=2&&t.h>=body*1.2);
  const examples=all.filter(t=>t.single&&t.conf>=80&&t.word.length>=3&&t.h>=body*.65&&t.h<body*1.45);
  const chart=rows(examples,body*2.6).filter(r=>r.length>=2&&r.some(t=>labels.some(l=>Math.abs(l.x-t.x)<scale*.05&&t.y>l.y&&t.y-l.y<body*3.5))).flat();
  picked=[...focus,...chart];source=all;
 }else if(kind==='short'){
  const good=items.filter(t=>ok(t)&&t.single);
  picked=good.length?good:items.filter(ok);
 }else if(kind==='text'){
  const lines=items.filter(t=>!t.single&&t.conf>60&&t.h>=scale*.012&&t.word.length>2&&!skip.has(t.word));
  if(alternate){
   const secondary=positioned(alternate.tsv);
   // Recover high-confidence words at uncertain positions, never add a guessed spelling.
   for(const t of secondary){
    if(t.single||t.conf<86||t.word.length<3||skip.has(t.word))continue;
    if(lines.some(j=>j.word.includes(t.word)&&Math.abs(j.y-t.y)<t.h&&Math.abs(j.x-t.x)<2*t.h))continue;
    if(items.some(j=>!j.single&&j.conf<90&&Math.abs(j.y-t.y)<t.h&&Math.abs(j.x-t.x)<t.h*1.35))lines.push(t);
   }
  }
  const common=word=>/(?:ai|ay|ee|ea|oa|oo|sh|ch|ng|ar|er|or|ow|ou)/.test(word);
  picked=lines.sort((a,b)=>Number(common(b.word))-Number(common(a.word))||a.y-b.y);
 }
 const selected=distinct(picked.map(t=>t.word)).slice(0,kind==='grid'?64:8);
 const pool=kind==='unclear'||kind==='guide'||kind==='grid'?[]:source.filter(t=>ok(t)&&t.word.length>2&&!skip.has(t.word)&&t.conf>=89);
 const others=distinct([...picked,...pool].map(t=>t.word)).filter(w=>!selected.includes(w)).slice(0,60);
 return {kind,selected,others,review:check.map(t=>t.word)};
}

