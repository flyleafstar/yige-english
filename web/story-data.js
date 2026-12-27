import {stories} from './stories.js';
export const featured={
 '0008':['singing','clapping','waving','listening','stretching'],
 '0327':['water','fish','birds'],
 '0156':['food','happy','slowly','crocodile'],
 '0087':['read','busy','myself'],
 '0001':['bed','short','tall','low','fork']
};
export const spoken=new Set(Object.values(featured).flat());
export const findStory=code=>stories.find(s=>s.code===code);
export const storyPath=(code,p,j,lang)=>'stories/'+code+'/'+lang+p+'-'+j+'.mp3';
export const artPath=(code,p)=>'audio/stories/'+code+'/'+p+'.jpg';
export const storyId=code=>'yige-story-'+code;
export const storyFor=book=>findStory(book?.originStory);
export function translation(book,p,i){
 const meta=storyFor(book),example=meta?.pages[p]?.[i];
 return example&&example.en===book.pages[p].lines[i]?.text?example:null;
}
export async function makeStory(meta){
 const adds=[],pages=[];
 async function load(path){
  const reply=await fetch(path);
  if(!reply.ok)throw Error('这本书还没下载完整。请联网打开首页，再试一次。');
  const b=await reply.blob();
  if(!b.size)throw Error('缺少示范音或图片。');
  const id=crypto.randomUUID();adds.push([id,b]);return id;
 }
 for(const [p,rows] of meta.pages.entries()){
  const img=await load(artPath(meta.code,p+1)),lines=[];
  for(const [j,r] of rows.entries()){
   const model=await load('audio/'+storyPath(meta.code,p+1,j,'en'));
   lines.push({text:r.en,model,boxes:[],flag:false});
  }
  pages.push({img,lines});
 }
 return {adds,book:{id:storyId(meta.code),title:meta.title,originStory:meta.code,at:Date.now(),completed:[],pages}};
}
