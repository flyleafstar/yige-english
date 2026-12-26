import {inkLayer} from './layout.js';
// All OCR assets are self-hosted. Keep a worker only while the editor is open.
import {classify,select} from './select.js';
let active;
export function stopScan(){
 if(active){active.cancelled=true;active.worker?.terminate();active=null}
}
export async function prepare(file){
 if(file.size>30*1024*1024)throw Error('照片太大了，请先裁出单词区域。');
 const url=URL.createObjectURL(file);
 try{
  const img=new Image();img.src=url;
  await img.decode().catch(()=>{throw Error('照片打不开，请试试 JPG、PNG 或截图。')});
  const canvas=document.createElement('canvas'),scale=Math.min(2,1900/Math.max(img.naturalWidth,img.naturalHeight));
  canvas.width=Math.round(img.naturalWidth*scale);canvas.height=Math.round(img.naturalHeight*scale);
  const g=canvas.getContext('2d');g.fillStyle='white';g.fillRect(0,0,canvas.width,canvas.height);g.drawImage(img,0,0,canvas.width,canvas.height);
  return canvas;
 }finally{URL.revokeObjectURL(url)}
}
export async function recognize(canvas,progress,story=false){
 stopScan();
 const job={offset:12,portion:45};active=job;
 const path=f=>new URL('vendor/'+f,document.baseURI).href;
 let timeout;
 const task=async()=>{
  const worker=await Tesseract.createWorker('eng',1,{
    workerPath:path('worker.min.js'),corePath:path('tesseract-core-lstm.wasm.js'),langPath:path(''),
    workerBlobURL:false,cacheMethod:'none',
    logger:m=>{if(!job.cancelled&&!story)progress(m.status==='recognizing text'?Math.round(job.offset+m.progress*job.portion):job.offset)},
    errorHandler:e=>console.warn('OCR',e.message)
  });
  if(job.cancelled){worker.terminate();return ''}
  job.worker=worker;
  if(story){
   const {extract}=await import('./storyscan.js');
   return extract(canvas,worker,p=>{if(!job.cancelled)progress(p)});
  }
  await worker.setParameters({tessedit_pageseg_mode:'11',user_defined_dpi:'180'});
  const scale=Math.min(canvas.width,canvas.height);
  const read=async layer=>(await worker.recognize(layer,{},{text:true,tsv:true})).data;
  const primary=classify(await read(inkLayer(canvas).canvas),scale);
  if(job.cancelled)return;
  job.offset=58;job.portion=41;
  let alternate;
  if(primary.kind==='guide'||primary.kind==='text'&&primary.items.some(t=>!t.single&&t.word.length>2&&t.conf<60)){
   alternate=await read(inkLayer(canvas,false,.14).canvas);
  }
  return select(primary,alternate,scale);
 };
 try{
  return await Promise.race([task(),new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('这页识别超时，请只拍文字和配图再试。')),story?90000:45000)})]);
 }finally{clearTimeout(timeout);if(active===job)stopScan()}
}
