// One brush works at either scale, from a fraction of a second to a month.
function brush(box,onMove,onEnd){
  const zone=el('div',undefined,'selection');
  const left=el('button'),right=el('button');
  let lo=0,hi=1,min=.02;
  zone.append(left,right);
  box.append(zone);
  function set(a,b,minimum=min){
    min=minimum;
    lo=Math.min(1-min,Math.max(0,a)); hi=Math.min(1,Math.max(lo+min,b));
    zone.style.left=100*lo+'%';zone.style.width=100*(hi-lo)+'%';
    for(const [index,button] of [left,right].entries()){
      button.setAttribute('aria-label',index?'End of selection':'Start of selection');
      button.setAttribute('role','slider');
      button.setAttribute('aria-valuenow',Math.round((index?hi:lo)*100));
    }
  }
  function move(a,b){set(a,b);onMove(lo,hi)}
  for(const button of [left,right]){
    button.onkeydown=e=>{
      const dir={ArrowLeft:-1,ArrowRight:1}[e.key];
      if(!dir)return;
      e.preventDefault();
      const d=dir*(e.shiftKey?.05:.005);
      if(button===left)move(Math.min(lo+d,hi-min),hi);
      else move(lo,hi+d);
      onEnd?.(lo,hi);
    };
  }
  let drag;
  const position=e=>{
    const r=box.getBoundingClientRect();
    return Math.min(1,Math.max(0,(e.clientX-r.left)/r.width));
  };
  box.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0)return;
    const x=position(e);
    drag={x,a:lo,b:hi,type:e.target===left?'left':e.target===right?'right':x>=lo&&x<=hi&&hi-lo<.999?'pan':'draw'};
    box.setPointerCapture(e.pointerId);
  };
  box.onpointermove=e=>{
    if(!drag||!e.isPrimary)return;
    const {x,a,b,type}=drag,p=position(e);
    if(type==='left')move(Math.min(p,b-min),b);
    else if(type==='right')move(a,Math.max(a+min,p));
    else if(type==='pan'){
      const delta=Math.max(-a,Math.min(1-b,p-x));move(a+delta,b+delta);
    }else if(Math.abs(x-p)>min)move(Math.min(x,p),Math.max(x,p));
  };
  box.onpointerup=e=>{
    if(!drag)return;
    const {x,a,b,type}=drag;
    if(Math.abs(position(e)-x)<.004&&(type==='pan'||type==='draw')){
      const length=b-a>.99?Math.max(.15,min):b-a;
      const start=Math.min(1-length,Math.max(0,x-length*.15));
      move(start,start+length);
    }
    drag=null;onEnd?.(lo,hi);
  };
  box.onpointercancel=()=>{drag=null};
  return set;
}
let currentReel,context,decoded=new Map();
function stopBirdAudio(){currentReel?.stop();stopStream()}
function silence(){$('audio')?.pause();stopBirdAudio()}
function makePlayer(host){
  host.innerHTML='<div class="spread reelTop"><button class="go"></button><output></output><button class="toggle">Spectrogram</button></div>'+
    '<div class="tape"><svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true"></svg><img hidden alt=""><i></i></div>'+
    '<div class="spread tapeScale"></div><div class="spread hint"><span>Drag to select · pull the handles to trim</span><button class="all">Full clip</button></div>';
  const get=q=>host.querySelector(q),box=get('.tape'),go=get('.go'),line=get('i'),out=get('output');
  let progress;
  let file,origin,start,end,duration,source,offset,frame,request=0,playing=false,focusStart,focusEnd;
  function render(t){
    get('.all').textContent=start===0&&end===duration&&focusEnd-focusStart<duration?'Reset selection':'Full clip';
    line.style.left=t/duration*100+'%';
    if(progress)progress.style.clipPath='inset(0 '+(100-100*t/duration)+'% 0 '+100*start/duration+'%)';
    out.textContent=clock(origin+Math.floor(t))+' – '+clock(origin+Math.round(end))+'  ·  '+Math.max(1,Math.round(end-t))+'s';
  }
  function button(state){
    host.classList.toggle('playing',state==='Pause');

    go.innerHTML=icon(state!=='Pause',15)+' '+state;
    go.setAttribute('aria-label',state+' selection');
  }
  function stop(){
    request++;cancelAnimationFrame(frame);
    if(source){source.onended=null;source.stop();source=null}
    playing=false;button('Play');render(start);
  }
  const set=brush(box,(a,b)=>{
    stop();start=a*duration;end=b*duration;offset=start;render(start);
  });
  function select(a,b){
    start=offset=a;end=b;stop();set(a/duration,b/duration,Math.min(.12,2/duration));render(a);
  }
  async function play(){
    if(playing){
      if(source)offset=Math.min(end,offset+context.currentTime-source.began);
      stop();render(offset);return;
    }
    silence();currentReel=api;
    if(offset>=end-.05)offset=start;
    const ticket=++request;
    playing=true;button('Loading');
    try{
      context??=new AudioContext();
      await context.resume();
      if(!decoded.has(file))decoded.set(file,fetch('/projects/hamilton/assets/reel'+file+'.mp3').then(r=>r.arrayBuffer()).then(data=>context.decodeAudioData(data)));
      const buffer=await decoded.get(file);
      if(ticket!==request)return;
      source=context.createBufferSource();source.buffer=buffer;
      const gain=context.createGain(),t=context.currentTime,d=end-offset;
      gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(1,t+.01);
      gain.gain.setValueAtTime(1,t+d-.01);gain.gain.linearRampToValueAtTime(0,t+d);
      source.connect(gain).connect(context.destination);
      source.began=t;source.onended=()=>{source=null;offset=start;stop()};
      source.start(t,offset,d);button('Pause');
      const paint=()=>{render(Math.min(end,offset+context.currentTime-t));frame=requestAnimationFrame(paint)};
      paint();
    }catch(e){decoded.delete(file);if(ticket===request){stop();out.textContent='Could not play · retry'}console.error(e)}
  }
  go.onclick=play;
  get('.all').onclick=()=>select(start===0&&end===duration?focusStart:0,start===0&&end===duration?focusEnd:duration);
  get('.toggle').onclick=()=>{
    const img=get('img');img.hidden=!img.hidden;get('.tape svg').toggleAttribute('hidden',!img.hidden);
    if(!img.hidden)img.src='/projects/hamilton/assets/reel'+file+'.png';
    get('.toggle').textContent=img.hidden?'Spectrogram':'Waveform';
    box.classList.toggle('spec',!img.hidden);
  };
  function load(index,time,a,b,meta){
    if(currentReel===api)stop();
    const switching=file!==undefined;
    file=index;origin=time;duration=meta.length;focusStart=a;focusEnd=b;
    const points=meta.env.map((v,j,all)=>{
      const n=all.slice(Math.max(0,j-3),j+4);
      return n.reduce((a,b)=>a+b,0)/n.length;
    });
    const top=points.map((v,i)=>[i*1000/(points.length-1),50-v*.49]);
    const waveform=get('.tape svg'),id=host.id+'-envelope';
    waveform.innerHTML='<defs><path id="'+id+'" d="M'+top.concat(top.map(([x,y])=>[x,100-y]).reverse()).map(([x,y])=>x.toFixed(2)+' '+y.toFixed(2)).join(' L')+' Z"/></defs>'+
      '<use href="#'+id+'" fill="#81c9be"/><use href="#'+id+'" fill="#eea353"/>';
    progress=waveform.lastElementChild;
    if(!get('img').hidden)get('img').src='/projects/hamilton/assets/reel'+file+'.png';
    get('img').alt='Spectrogram from 0 to '+meta.top+' Hz';
    get('.tapeScale').replaceChildren(...[0,.25,.5,.75,1].map(n=>el('span',clock(origin+Math.round(n*duration)))));
    select(a,b);button('Play');
    window.archiveMotion?.reel(host,switching);
  }
  const api={load,stop,select,play};return api;
}
