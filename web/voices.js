// Narration preferences apply only to examples. The learner's recordings stay untouched.
export const defaults={zh:'auto',en:'auto',pace:1,repeat:1};
const key='yige.speech.1';
let saved;
try{saved=JSON.parse(localStorage.getItem(key))}catch{}
export const prefs={...defaults,...saved};
if(![.78,.9,1].includes(prefs.pace))prefs.pace=1;
if(![1,2].includes(prefs.repeat))prefs.repeat=1;
export function remember(next){
 try{localStorage.setItem(key,JSON.stringify(next))}catch{throw Error('无法保存偏好，请允许浏览器使用本机存储。')}
 Object.assign(prefs,next);
}
export const scripts={
 hello:'欢迎来到一格英语！一起读本书吧。',listen:'仔细听，找出这个词。',build:'点一点，拼出这个词吧！',
 speak:'听完了，点话筒，跟我读。',try:'再听一遍，慢慢来。',ok:'答对啦！',great:'拼对啦！',
 win:'太棒了！星星集齐啦！',next:'一颗星星，送给你！',quiet:'再靠近一点，大声读吧。',
 replay:'录好啦！听听看。',again:'换一块试试？',star:'打卡成功！快去看看新贴纸吧。',saved:'录音存好啦。',done:'读完啦！',miss:'试试亮起来的那一块。',self:'大声读一遍，再点我读好了。',
 routeWords:'听一听，再点积木拼单词。',routeListen:'你听到了哪个词？',routeFill:'少了哪一块呢？',routeRead:'先听示范，再点话筒，自己读。',
 routeKeep:'听听看，喜欢就保存吧。',routeWin:'今天的任务完成啦！',routeAgain:'别着急，再听一遍。',routeEnd:'七站都完成啦！一起来听你的故事吧。',
 routePlay:'来，听听你读的故事。',routeTurn:'轮到你啦！'
};
export function devices(lang){
 const pattern=lang==='zh'?/^(zh[-_](CN|Hans|TW)|cmn\b)/i:/^en[-_]/i;
 return (window.speechSynthesis?.getVoices()||[]).filter(v=>v.localService&&pattern.test(v.lang)&&
 !/^(Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley|Bad News|Good News|Albert|Bahh|Bells|Boing|Bubbles|Cellos|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox)(\s|\(|$)/i.test(v.name));
}
export function selectVoice(lang,value){
 const list=devices(lang);
 if(['pack','light','kind'].includes(value))return;
 const voice=list.find(v=>v.voiceURI===value);
 if(voice)return voice;
 const top=lang==='zh'?list.filter(v=>!/TW/i.test(v.lang)):list;
 return top.find(v=>/premium|enhanced|高品质|增强|优质|精进/i.test(v.name))||
  top.find(v=>lang==='zh'?/Tingting|婷婷|Lili|Lian/i.test(v.name):/Samantha|Ava|Serena|Allison/i.test(v.name))||
  top.find(v=>v.default)||top.find(v=>/US|GB/i.test(v.lang))||top[0]||list[0];
}
// Short overlapping waveform segments line up at the closest phase.
// Reuse native samples so the pitch doesn't drop when a lesson slows down.
export function stretch(ctx,data,rate){
 if(rate===1||data.duration<.16||data.duration>65)return data;
 const x=data.getChannelData(0),sr=data.sampleRate,n=x.length;
 const hop=Math.round(sr*.024),overlap=Math.round(sr*.012),span=Math.round(sr*.009);
 const length=Math.round(n/rate),out=ctx.createBuffer(1,length,sr),y=out.getChannelData(0);
 y.set(x.subarray(0,hop+overlap));
 for(let t=hop;t<length;t+=hop){
  let anchor=Math.round(t*rate),best=anchor,score=-Infinity;
  if(t+overlap<length&&anchor+overlap+span<n){
   let power=0;
   for(let j=0;j<overlap;j+=5)power+=y[t+j]**2;
   if(power>.00001){
    for(let pos=anchor-span;pos<=anchor+span;pos+=3){
     let dot=0,norm=.000001;
     for(let j=0;j<overlap;j+=5){dot+=y[t+j]*x[pos+j];norm+=x[pos+j]**2}
     const v=dot/Math.sqrt(norm*power)-.045*Math.abs(pos-anchor)/span;
     if(v>score){score=v;best=pos}
    }
   }
  }
  const range=Math.min(hop+overlap,length-t,n-best);
  for(let j=0;j<range;j++){
   const u=j>=overlap?1:j/overlap;
   y[t+j]=y[t+j]*(1-u)+x[best+j]*u;
  }
 }
 return out;
}
