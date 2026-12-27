export const campText=[
 ['It is a sunny day.','We pack a bag.'],
 ['Dad has a map.','We find our way.'],
 ['We put up a tent.','It starts to rain.'],
 ['We play in the tent.','What a fun day!']
];
const art=[7,6,3,3];
export const sampleId='yige-camp-v1';
async function paint(index){
 const canvas=document.createElement('canvas');
 canvas.width=900;canvas.height=1080;
 const c=canvas.getContext('2d'),rain=index===2;
 const gradient=c.createLinearGradient(0,0,0,785);
 gradient.addColorStop(0,['#a4e2ea','#a9dcd9','#97b6d2','#ffc192'][index]);
 gradient.addColorStop(1,'#ffefc1');
 c.fillStyle=gradient;c.fillRect(0,0,900,1080);
 const oval=(x,y,w,h,color)=>{
  c.fillStyle=color;c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);c.fill();
 };
 const stamp=async(id,x,y,size)=>{
  const im=new Image();im.src='art/sticker'+id+'.webp';await im.decode();
  const scale=size/Math.max(im.width,im.height);
  c.drawImage(im,x-im.width*scale/2,y-im.height*scale/2,im.width*scale,im.height*scale);
 };
 if(!rain)oval(733,167,77,77,'#ffe684');
 for(const [x,y] of [[100,215],[630,124],[803,295]]){
  for(const [dx,dy,r] of [[0,0,44],[53,-20,64],[129,0,44],[65,22,67]])
   oval(x+dx,y+dy,r,dx===65?22:r,rain?'#e1e9ee':'#fffbee');
 }
 if(rain){
  c.lineWidth=7;c.lineCap='round';c.strokeStyle='#ffffff99';
  for(let i=0;i<80;i++){
   const x=i*129%910,y=i*101%480+90;
   c.beginPath();c.moveTo(x,y);c.lineTo(x-9,y+21);c.stroke();
  }
 }
 oval(10,807,776,356,'#83b791');oval(770,784,660,278,'#a5cd8d');oval(445,790,670,207,'#cde699');
 for(let i=0;i<50;i++){
  const x=(i*163)%910,y=605+i*43%136;
  oval(x,y,5,9,'#8fbe75');oval(x-10,y+5,5,6,i%3?'#fdf7ba':'#fffef6');
 }
 oval(450,664,225,40,'#55774544');await stamp(art[index],450,411,544);
 if(index===3)await stamp(5,674,572,186);
 if(index===1)await stamp(4,182,358,157);
 c.fillStyle='#27524e';c.font='bold 30px sans-serif';c.fillText('A DAY AT CAMP     /     0'+(index+1),48,69);
 c.fillStyle='#fffcf0';c.fillRect(0,795,900,285);oval(450,807,600,52,'#fffcf0');
 c.fillStyle='#1a504c';c.font='bold 57px Round, sans-serif';c.textAlign='center';
 campText[index].forEach((s,i)=>c.fillText(s,450,890+106*i,805));
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.94));
 if(!blob)throw Error('示例页创建失败，请重试。');
 return blob;
}
export async function campBook(){
 const adds=[],pages=[];
 const attach=blob=>{const id=crypto.randomUUID();adds.push([id,blob]);return id};
 for(const [i,phrases] of campText.entries()){
  const page={img:attach(await paint(i)),lines:[]};
  for(const [j,text] of phrases.entries()){
   const res=await fetch('audio/camp/'+(i*2+j)+'.mp3');
   if(!res.ok)throw Error('示范音还没下载好，请联网再试。');
   page.lines.push({text,model:attach(await res.blob()),boxes:[[.044,(817+106*j)/1080,.912,92/1080]]});
  }
  pages.push(page);
 }
 return {book:{id:sampleId,title:'A Day at Camp',at:Date.now(),completed:[],pages},adds};
}
