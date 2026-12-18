// Wire format in export_data.py. Integers are little endian, with equal byte
// positions adjacent across rows so gzip can compress repeated high bytes.
'use strict';
const root = '../data/';
const cache = new Map();
const first = Date.UTC(2026,0,1)/86400000;
const weekSeconds = 604800;
let metadata;

function read(bytes) {
  let pos=0;
  return (count,width,delta=false)=>{
    const out=new Uint32Array(count);
    if(pos+count*width>bytes.length)throw Error('Incomplete data');
    for(let b=0;b<width;b++){
      for(let i=0;i<count;i++)out[i]|=bytes[pos++]<<(8*b);
    }
    if(delta)for(let i=1;i<count;i++)out[i]+=out[i-1];
    return out;
  };
}

async function unpack(filename) {
  if(cache.has(filename))return cache.get(filename);
  const res=await fetch(root+filename);
  if(!res.ok)throw Error('Missing '+filename);
  const stream=res.body.pipeThrough(new DecompressionStream('gzip'));
  const bytes=new Uint8Array(await new Response(stream).arrayBuffer());
  // Limit retained arrays on phones.
  if(cache.size>=8)cache.delete(cache.keys().next().value);
  cache.set(filename,bytes);
  return bytes;
}

async function library(index,p) {
  const daily=Array(365).fill(0);
  // One byte per minute bounds memory even for the most common bird.
  const minutes=new Uint8Array(365*1440);
  let total=0,matched=0;
  const blocks=index.library[p.name];
  if(!Array.isArray(blocks))throw Error('Unknown species');
  const capacity=blocks.reduce((sum,block)=>sum+block[2],0);
  const times=new Uint32Array(capacity),keys=new Uint32Array(capacity);
  const scores=new Uint32Array(capacity),ranks=new Uint8Array(capacity),geoScores=new Int16Array(capacity);
  for(const [file,offset,count] of blocks){
    const bytes=await unpack(file),n=bytes.length/10;
    const col=read(bytes),position=col(n,4),score=col(n,3),rank=col(n,1),geo=col(n,2);
    let key=0;
    for(let i=offset;i<offset+count;i++){
      key+=position[i];
      if(score[i]<p.score*1000||(p.top==='1'&&rank[i]!==1))continue;
      const g=geo[i]-1;
      if((p.geo==='local'&&g<300)||(p.geo==='rare'&&(g<0||g>=300))||(p.geo==='unknown'&&g>=0))continue;
      const fid=key>>>11,start=(key%2048)*3,t=index.clocks[fid]+start;
      const m=Math.floor(t/60),day=Math.floor(m/1440);
      const minuteIndex=m-first*1440;
      if(!minutes[minuteIndex]){minutes[minuteIndex]=1;daily[day-first]++;total++}
      const x=p.absolute==='1'?m:m%1440;
      if(p.day!==undefined ? day!==+p.day : p.lo!==undefined&&(x<+p.lo||x>=+p.hi))continue;
      keys[matched]=key;
      times[matched]=t;
      scores[matched]=score[i];
      ranks[matched]=rank[i];
      geoScores[matched++]=g;
    }
  }
  const order=new Uint32Array(matched);
  for(let i=0;i<matched;i++)order[i]=i;
  order.sort(p.sort==='best'?(a,b)=>scores[b]-scores[a]||times[b]-times[a]:
    p.sort==='old'?(a,b)=>times[a]-times[b]:(a,b)=>times[b]-times[a]);
  const offset=Math.max(0,+p.offset||0),size=Math.min(64,+p.size||8);
  const hits=Array.from(order.subarray(offset,offset+size),i=>[
    keys[i]>>>11,(keys[i]%2048)*3,scores[i],ranks[i],geoScores[i]<0?null:geoScores[i]
  ]);
  return {first,daily,total,matched,hits};
}

async function interval(index,{from,to}){
  const found=new Map();
  for(const [week,file] of Object.entries(index.weeks)){
    const start=first*86400+week*weekSeconds;
    if(start>=to||start+weekSeconds<=from)continue;
    const bytes=await unpack(file),n=bytes.length/11,col=read(bytes);
    const ids=col(n,2),files=col(n,2),starts=col(n,2),scores=col(n,2),ranks=col(n,1),geo=col(n,2);
    for(let i=0;i<n;i++){
      const fid=files[i],sec=starts[i]*3,t=index.clocks[fid]+sec;
      if(t<from||t>=to)continue;
      const id=ids[i],score=scores[i]+65000;
      if(!found.has(id))found.set(id,{id,t,minutes:new Set()});
      const row=found.get(id);
      row.minutes.add(Math.floor(t/60));
      if(!row.peak||score>row.peak[2]||(score===row.peak[2]&&t<row.t)){
        row.t=t;
        row.peak=[fid,sec,score,ranks[i],geo[i]?geo[i]-1:null];
      }
    }
  }
  const rows=Array.from(found.values()).sort((a,b)=>b.minutes.size-a.minutes.size||a.id-b.id)
    .slice(0,6).map(({id,minutes,peak})=>({name:index.names[id],count:minutes.size,peak}));
  return {total:found.size,rows};
}

async function echo(index,{fid,start}){
  const chunk=Math.floor(fid/64),n=index.echo[chunk];
  if(!n)throw Error('No starting clip');
  const bytes=await unpack('echo-'+chunk+'.bin'),col=read(bytes);
  const keys=col(n,4,true),labels=col(n,2),counts=col(n,1);
  const i=keys.indexOf(fid*2048+start/3);
  if(i<0)throw Error('Unknown starting clip');
  const pairs=(bytes.length-7*n)/3,ids=col(pairs,1),scores=col(pairs,2);
  const offset=counts.subarray(0,i).reduce((s,v)=>s+v,0);
  const day=f=>new Date(index.clocks[f]*1000).toISOString().slice(0,10);
  const source=day(fid),name=index.names[labels[i]],nearest={},different={};
  for(let j=offset;j<offset+counts[i];j++){
    const p=index.picks[ids[j]],date=day(p.fid),score=.5+scores[j]/100000;
    if(date===source)continue;
    const hit={fid:p.fid,start:p.start,name:p.name,score};
    if(!nearest[date]||nearest[date].score<score)nearest[date]=hit;
    if(p.name!==name&&(!different[date]||different[date].score<score))different[date]=hit;
  }
  return {reviewed:true,seed:{fid:+fid,start:+start,name},nearest,different,
    count:index.picks.filter(p=>day(p.fid)!==source).length};
}

self.onmessage=async({data:{id,kind,params}})=>{
  try{
    const index=await (metadata??=fetch(root+'index.json').then(r=>r.json()).catch(e=>{metadata=null;throw e}));
    const result=await ({library,interval,echo})[kind](index,params);
    postMessage({id,result});
  }catch(error){postMessage({id,error:error.message})}
};
