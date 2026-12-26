// The first visit may still be controlled by the previous, word-only release.
// In that case let the new worker finish before importing shared modules.
async function ready(){
 if(!('serviceWorker' in navigator)||new URL(location.href).searchParams.has('test'))return;
 const sw=navigator.serviceWorker;
 if(!sw.controller){sw.register('./sw.js').catch(()=>{});return}
 if(await caches.match(new URL('reader.js',location.href)))return;
 const reg=await sw.register('./sw.js');
 await reg.update();
 const worker=reg.installing||reg.waiting;
 if(worker&&!['activated','redundant'].includes(worker.state))await new Promise(done=>{
  worker.addEventListener('statechange',()=>{if(['activated','redundant'].includes(worker.state))done()});
  setTimeout(done,12000);
 });
}
ready().catch(()=>{}).then(()=>import('./reader.js')).catch(()=>{
 document.getElementById('app').textContent='绘本页面未能加载，请连接网络后刷新。';
});
