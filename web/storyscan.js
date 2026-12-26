import {inkLayer} from './layout.js';
import {classify} from './select.js';
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
const med=a=>a.length?a.sort((a,b)=>a-b)[Math.floor(a.length/2)]:0;
const avg=a=>a.reduce((s,v)=>s+v,0)/a.length;
function parse(data){
 const out=[];
 for(const r of data.tsv.split('\n')){
  const c=r.split('\t');if(c[0]!=='5')continue;
  const [x,y,w,h,conf]=c.slice(6,11).map(Number);
  out.push({text:c[11],line:c.slice(1,5).join('_'),x,y,w,h,conf,cx:x+w/2,cy:y+h/2});
 }
 return out;
}
function anchors(data,scale){
 const blocks=new Map();
 for(const t of parse(data)){
  if(!/^[“"‘']?[a-z]/i.test(t.text)||t.conf<45||t.h<scale*.011)continue;
  if(!blocks.has(t.line))blocks.set(t.line,[]);
  blocks.get(t.line).push(t);
 }
 const lines=[];
 for(const words of blocks.values()){
  const reliable=words.filter(t=>t.conf>=70);
  if(reliable.length<2||!reliable.some(t=>t.text.length>2))continue;
  const h=med(words.map(t=>t.h));
  const links=lines.filter(l=>Math.abs(l.at(words[0].cx)-words[0].cy)<.82*h&&Math.abs(l.right-words[0].x)<3.2*h);
  let row=links[0];
  if(!row){row={words:[]};lines.push(row)}
  row.words.push(...words);
  const pts=row.words.sort((a,b)=>a.x-b.x);
  row.h=med(pts.map(t=>t.h));
  row.left=pts[0].x;row.right=pts.at(-1).x+pts.at(-1).w;
  row.at=x=>{
   let [a,b]=[pts[0],pts.at(-1)];
   for(let i=1;i<pts.length;i++)if(x<pts[i].cx){a=pts[i-1];b=pts[i];break}
   return a.cy+clamp((b.cy-a.cy)/Math.max(b.cx-a.cx,1),-.16,.16)*(x-a.cx);
  };
 }
 return lines.sort((a,b)=>a.words[0].cy-b.words[0].cy);
}
// Follow the baseline of the printed glyphs instead of assuming that a bent page is flat.
function trace(row,groups,scale){
 const h=row.h;
 const pool=groups.filter(g=>g.h>h*.41&&g.h<h*1.7&&g.w<h*1.44&&g.w>1&&g.size/(g.w*g.h)>.11).sort((a,b)=>a.cx-b.cx);
 const middle=pool.filter(g=>g.cx>row.left&&g.cx<row.right&&Math.abs(g.cy-row.at(g.cx))<h*.58);
 if(middle.length<4)return null;
 const size=med(middle.map(t=>t.h));
 const pts=middle.slice();
 for(const dir of [-1,1]){
  let prev=dir<0?pts[0]:pts.at(-1);
  const extra=pool.filter(g=>(g.cx-prev.cx)*dir>0);
  if(dir<0)extra.reverse();
  for(const g of extra){
   const end=dir<0?pts.slice(0,5):pts.slice(-5);
   if(Math.abs(g.cx-prev.cx)>size*2.75)break;
   if(Math.abs(g.cy-med(end.map(t=>t.cy)))>size*.66)continue;
   if(dir<0)pts.unshift(g);else pts.push(g);
   prev=g;
  }
 }
 const x0=Math.max(0,Math.floor(pts[0].x0-size*1.29)),x1=pts.at(-1).x1+Math.round(size*.88);
 const base=x=>{
  let local=pts.filter(t=>Math.abs(t.cx-x)<size*2.3);
  if(!local.length)local=[pts.reduce((a,b)=>Math.abs(a.cx-x)<Math.abs(b.cx-x)?a:b)];
  const anchor=med(local.map(t=>t.y1));
  return avg(local.filter(t=>Math.abs(t.y1-anchor)<size*.28).map(t=>t.y1));
 };
 const curve=[];
 for(let x=x0;x<=x1;x+=8)curve.push(base(x));
 const smooth=curve.map((_,i)=>avg(curve.slice(Math.max(0,i-5),i+6)));
 return {x0,x1,size,old:curve,curve:smooth,y0:Math.min(...pts.map(t=>t.y0)),y1:Math.max(...pts.map(t=>t.y1))};
}
// Contrast-normalize each region separately, including the edges hit by glare.
function strip(canvas,r,mode=1){
 const w=canvas.width,h=canvas.height,W=Math.min(w,r.x1)-r.x0,H=Math.round(r.size*2.34);
 const out=document.createElement('canvas');out.width=W;out.height=H;
 const ctx=out.getContext('2d',{willReadFrequently:true});
 ctx.fillStyle='white';ctx.fillRect(0,0,W,H);
 for(let x=0;x<W;x++){
  const i=Math.floor(x/8),f=x/8-i;
  const mid=r.curve[i]*(1-f)+(r.curve[i+1]||r.curve[i])*f;
  ctx.drawImage(canvas,r.x0+x,Math.round(mid-H*.675),1,H,x,0,1,H);
 }
 const im=ctx.getImageData(0,0,W,H),data=im.data;
 const g=new Uint8Array(W*H);
 for(let i=0;i<g.length;i++)g[i]=mode===2?data[i*4+2]:(data[4*i]*3+data[4*i+1]*6+data[4*i+2])/10;
 const soft=new Float32Array(g.length),ink=new Float32Array(g.length);
 const radius=Math.round(.42*r.size);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const j=y*W+x;
  let sum=0,n=0;
  for(let t=Math.max(0,y-radius);t<=Math.min(H-1,y+radius);t++){sum+=g[t*W+x];n++}
  soft[j]=sum/n;
 }
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const j=y*W+x;
  let sum=0,n=0;
  for(let t=Math.max(0,x-radius);t<=Math.min(W-1,x+radius);t++){sum+=soft[y*W+t];n++}
  ink[j]=Math.max(0,sum/n-g[j]);
 }
 for(let x=0;x<W;x+=4){
  const vals=[];
  for(let xx=Math.max(0,x-8);xx<Math.min(W,x+12);xx+=2)for(let y=Math.floor(H*.1);y<H*.86;y++)vals.push(ink[y*W+xx]);
  vals.sort((a,b)=>b-a);
  const delta=Math.max(10,vals[Math.floor(vals.length*.04)]);
  for(let xx=x;xx<Math.min(x+4,W);xx++)for(let y=0;y<H;y++){
   const j=y*W+xx,u=ink[j]/delta;
   const v=mode?clamp(335-u*410,0,255):u>.36?0:255;
   data[j*4]=data[j*4+1]=data[j*4+2]=v;
  }
 }
 ctx.putImageData(im,0,0);
 const result=document.createElement('canvas');result.width=W+40;result.height=H+24;
 const dest=result.getContext('2d');dest.fillStyle='white';dest.fillRect(0,0,W+40,H+24);dest.drawImage(out,20,12);
 return result;
}
function darkStrip(canvas,r,mode=0){
 const w=canvas.width,h=canvas.height,W=Math.min(w,r.x1)-r.x0,H=Math.round(r.size*2.34);
 const out=document.createElement('canvas');out.width=W;out.height=H;
 const ctx=out.getContext('2d',{willReadFrequently:true});
 ctx.fillStyle='white';ctx.fillRect(0,0,W,H);
 for(let x=0;x<W;x++){
  const i=Math.floor(x/8),f=x/8-i;
  const mid=r.old[i]*(1-f)+(r.old[i+1]||r.old[i])*f;
  ctx.drawImage(canvas,r.x0+x,Math.round(mid-H*.675),1,H,x,0,1,H);
 }
 const im=ctx.getImageData(0,0,W,H),data=im.data;
 const g=new Uint8Array(W*H);
 for(let i=0;i<g.length;i++)g[i]=(data[4*i]*3+data[4*i+1]*6+data[4*i+2])/10;
 for(let x=0;x<W;x+=6){
  const vals=[];
  for(let xx=Math.max(0,x-18);xx<Math.min(W,x+24);xx+=2)for(let y=Math.floor(H*.18);y<H*.79;y++)vals.push(g[y*W+xx]);
  vals.sort((a,b)=>a-b);
  const white=vals[Math.floor(vals.length*.72)],black=vals[Math.floor(vals.length*.031)];
  for(let xx=x;xx<Math.min(x+6,W);xx++)for(let y=0;y<H;y++){
   const j=y*W+xx,ink=(white-g[j])/Math.max(22,white-black);
   const v=mode?clamp(310-ink*355,0,255):ink>.39?0:255;
   data[j*4]=data[j*4+1]=data[j*4+2]=v;
  }
 }
 ctx.putImageData(im,0,0);
 const result=document.createElement('canvas');result.width=W+40;result.height=H+24;
 const dest=result.getContext('2d');dest.fillStyle='white';dest.fillRect(0,0,W+40,H+24);dest.drawImage(out,20,12);
 return result;
}
const bare=t=>t.replace(/^[^A-Za-z]+|[^a-zA-Z]+$/g,'');
function reconcile(row,r,readings){
 const chosen=[],candidates=[],size=r.size;
 for(const [source,tokens] of [row.words,...readings].entries()){
  for(const t of tokens){
   const word=bare(t.text),v=word.toLowerCase();
   if(!/^[a-z]+(?:['’\-][a-z]+)*$/i.test(word)||word.length===1&&!/^[ai]$/i.test(word))continue;
   if(t.conf<34||t.text.match(/\d/))continue;
   const cx=t.cx+(source?r.x0-20:0);
   if(cx<r.x0+size*.41||cx>r.x1||t.w<1)continue;
   candidates.push({cx,word,v,text:t.text,source,conf:t.conf,w:t.w});
  }
 }
 for(const a of candidates){
  const twins=candidates.filter(b=>Math.abs(a.cx-b.cx)<size&&a.v===b.v);
  a.score=a.conf+3*twins.length+(a.source===0?1:0)+(a.source===1?1:0);
  if(a.word.length>1&&/[A-Z]/.test(a.word.slice(1)))a.score-=12;
  if(twins.length===1&&a.conf<67&&a.source)a.score-=35;
 }
 // If another OCR pass sees two words at the same place with real whitespace,
 // prefer that segmentation to a run-on token made of the very same letters.
 for(const a of candidates)for(const b of candidates){
  if(a.source!==b.source||b.cx-a.cx-(a.w+b.w)/2<size*.23)continue;
  const merged=candidates.find(c=>c.source!==a.source&&c.v===a.v+b.v&&Math.abs(c.cx-((a.cx-a.w/2)+(b.cx+b.w/2))/2)<size*.7);
  if(merged&&a.conf>55&&b.conf>55)merged.score-=70;
 }
 for(const c of candidates.sort((a,b)=>b.score-a.score)){
  if(c.score<49||chosen.some(w=>Math.abs(w.cx-c.cx)<Math.max(size*.84,(w.w+c.w)*.38)))continue;
  chosen.push(c);
 }
 chosen.sort((a,b)=>a.cx-b.cx);
 return chosen.map(c=>{
  const peers=candidates.filter(t=>Math.abs(t.cx-c.cx)<size&&t.v===c.v);
  const terminal=peers.find(t=>t.conf>65&&/[.!?]/.test(t.text))||c;
  let punct=terminal.text.match(/[.!?]+[”"]?$/)?.[0]||(/,$/.test(c.text)?',':'');
  if(punct.endsWith('"'))punct=punct.slice(0,-1)+'”';
  const open=/^[“"]/.test(c.text)&&(!c.source||/[”"]$/.test(terminal.text));
  const word=peers.find(t=>t.word===c.v&&t.conf>=86)?.word||c.word;
  return {word,conf:c.conf,uncertain:c.conf<75||peers.length===1&&c.conf<88||candidates.some(t=>Math.abs(t.cx-c.cx)<size*.79&&t.v!==c.v&&t.conf>=68),punct,open,x:c.cx-c.w/2,w:c.w,y:r.y0,h:r.y1-r.y0+1};
 });
}
export async function extract(canvas,worker,progress=()=>{}){
 await worker.setParameters({tessedit_pageseg_mode:'11',user_defined_dpi:'180'});
 const read=async layer=>(await worker.recognize(layer,{},{text:true,tsv:true})).data;
 const scale=Math.min(canvas.width,canvas.height);
 const primary=await read(inkLayer(canvas).canvas);
 const type=classify(primary,scale).kind;
 if(type==='grid'||type==='guide')return {rows:[],type};
 const lines=anchors(primary,scale),rows=[];
 progress(42);
 const {groups}=inkLayer(canvas,false,.073);
 await worker.setParameters({tessedit_pageseg_mode:'7'});
 for(const [i,row] of lines.entries()){
  const r=trace(row,groups,scale);
  if(!r)continue;
  const alt=parse(await read(strip(canvas,r,2)));
  const shift=Math.round(r.size*.59);
  const dark=darkStrip(canvas,{...r,x0:r.x0+shift,old:r.old.slice(Math.round(shift/8))},1);
  const base=parse(await read(dark)).map(t=>({...t,cx:t.cx+shift}));
  const words=reconcile(row,r,[alt,base]);
  if(words.length&&words.some(t=>t.conf>73))rows.push(words);
  progress(45+54*(i+1)/lines.length);
 }
 return {rows,type};
}
export function sentences(rows,width,height,lexicon=new Set()){
 const lines=[];
 let part=[],boxes=[],flag=false;
 function end(){
  if(!part.length)return;
  let text=part.join(' ').replace(/^([“"]?)([a-z])/,(_,a,b)=>a+b.toUpperCase());
  if(!/[.!?][”"]?$/.test(text))text=text.replace(/[,;:]$/,'')+'.';
  lines.push({text,boxes,flag});part=[];boxes=[];flag=false;
 }
 for(const [j,row] of rows.entries()){
  let box=null;
  for(const [i,t] of row.entries()){
   const next=row[i+1]||rows[j+1]?.[0];
   let word=t.word;
   // Repair a damaged first glyph only if the book already supplied a unique clear match.
   if(!i&&t.uncertain&&word.length>=2&&!lexicon.has(word.toLowerCase())){
    const tail=word.toLowerCase();
    // If one letter vanished completely, only restore it on an incomplete, repeated-vowel fragment.
    const choices=[...lexicon].filter(w=>word.length>=3?w.length===word.length&&w.slice(1)===tail.slice(1):/^(.)\1$/.test(tail)&&w.slice(1)===tail);
    if(choices.length===1)word=choices[0];
   }
   flag||=t.uncertain;
   if(t.conf>=90&&!t.uncertain)lexicon.add(word.toLowerCase());
   const finish=next&&(!row[i+1]&&(next.y-t.y>Math.max(next.h,t.h)*2.5||/^[A-Z]/.test(next.word)&&!next.open&&!/^I$/.test(next.word))||t.punct===','&&/^[A-Z]/.test(next.word)&&!next.open&&next.word!=='I'&&i>0&&next!==row[1]);
   let punct=t.punct;
   if(finish&&punct===',')punct='.';
   part.push((t.open?'“':'')+word+punct);
   const x=clamp((t.x-4)/width,0,1),right=clamp((t.x+t.w+5)/width,0,1);
   if(!box){box=[x,clamp((t.y-3)/height,0,1),0,Math.min(1,(t.h+6)/height)];boxes.push(box)}
   box[2]=right-box[0];
   if(/[.?!]/.test(punct)||finish){end();box=null}
  }
 }
 end();
 return lines;
}
