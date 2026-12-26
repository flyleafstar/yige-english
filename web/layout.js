// Browser OCR preprocessing: local contrast preserves print in shadow. Remove long
// rules and fine speckles without using fixed page coordinates or a page template.
export function inkLayer(canvas,light=false,limit=.215){
 const w=canvas.width,h=canvas.height,n=w*h;
 const pixels=canvas.getContext('2d').getImageData(0,0,w,h).data;
 const lum=new Uint8Array(n),sum=new Uint32Array((w+1)*(h+1)),stride=w+1;
 for(let y=0,i=0;y<h;y++){
  let row=0;
  for(let x=0;x<w;x++,i++){
   const j=i*4;
   const l=(pixels[j]*3+pixels[j+1]*6+pixels[j+2])/10;
   lum[i]=light?255-l:l;
   row+=lum[i];sum[(y+1)*stride+x+1]=sum[y*stride+x+1]+row;
  }
 }
 const ink=new Uint8Array(n),r=Math.max(9,Math.round(Math.min(w,h)*(light?.037:.014)));
 for(let y=0,i=0;y<h;y++){
  const y1=Math.max(y-r,0),y2=Math.min(h,y+r+1);
  for(let x=0;x<w;x++,i++){
   const x1=Math.max(x-r,0),x2=Math.min(w,x+r+1);
   const avg=(sum[y2*stride+x2]-sum[y2*stride+x1]-sum[y1*stride+x2]+sum[y1*stride+x1])/((x2-x1)*(y2-y1));
   if(avg-lum[i]>Math.max(light?26:limit>=.2?20:11,avg*(light?.20:limit)))ink[i]=1;
  }
 }
 const groups=[],queue=new Int32Array(n),edge=Math.min(w,h);
 const out=document.createElement('canvas');out.width=w;out.height=h;
 const ctx=out.getContext('2d'),image=ctx.createImageData(w,h),dst=new Uint32Array(image.data.buffer);
 dst.fill(0xffffffff);
 const offsets=[-1,1,-w,w,1-w,1+w,-1-w,-1+w];
 for(let i=0;i<n;i++){
  if(!ink[i])continue;
  ink[i]=0;queue[0]=i;
  let len=1,x0=w,x1=0,y0=h,y1=0;
  for(let k=0;k<len;k++){
   const ix=queue[k],x=ix%w,y=Math.floor(ix/w);
   x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
   for(let j=0;j<8;j++){const t=ix+offsets[j];if(ink[t]){ink[t]=0;queue[len++]=t}}
  }
  const a=x1-x0+1,b=y1-y0+1;
  if(a>edge*.26||b>edge*.21||a/b>4.6||len<10||len/(a*b)<.065||a<2||b<3)continue;
  for(let k=0;k<len;k++)dst[queue[k]]=0xff000000;
  if(b>edge*.011&&a/b<1.9&&len>20)groups.push({x0,x1,y0,y1,w:a,h:b,cx:(x0+x1)/2,cy:(y0+y1)/2,size:len});
 }
 ctx.putImageData(image,0,0);
 return {canvas:out,groups};
}
