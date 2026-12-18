'use strict';
const echoState={visible:false, other:false, data:null, key:null, ticket:0};
const echoKey=r=>r.fid+':'+r.start;
const echoCopy=r=>echoState.reviewed.get(echoKey(r));
const echoPath=r=>'/projects/hamilton/assets/echo-'+r.fid+'-'+r.start;
// Use the media clock so buffering, replay and manual seeks follow the audio.
function trackEcho(){
  if(echoState.frame)cancelAnimationFrame(echoState.frame);
  const ended=stream.ended||!stream.getAttribute('src');
  for(const plot of document.querySelectorAll('.echoSpectrum')){
    const active=!ended&&stream.src.endsWith(plot.dataset.clip);
    plot.classList.toggle('sounding',active);
    if(active)plot.style.setProperty('--elapsed',Math.min(100,stream.currentTime/3*100)+'%');
  }
  if(!ended&&!stream.paused&&stream.src.includes('/projects/hamilton/assets/echo-')){
    echoState.frame=requestAnimationFrame(trackEcho);
  }
}
function initEchoes(){
  const stored=Object.values(archive.files).filter(f=>f[8]);
  if(!stored.length)$('echoNote').textContent='No saved embeddings yet.';
  if(!stored.length)return;
  $('echoCoverage').textContent=archive.echoPicks.length+' reviewed examples. The full embedding archive stays offline.';
  const s=echoState;
  s.reviewed=new Map(archive.echoPicks.map(r=>[echoKey(r),r]));
  if(!s.started){
    s.started=true;
    for(const event of ['playing','seeked','ended','emptied','pause'])stream.addEventListener(event,trackEcho);
    for(const pick of archive.echoPicks.filter(p=>p.hint).sort((a,b)=>a.order-b.order)){
      $('echoPreset').add(new Option(pick.name,echoKey(pick)));
    }
    $('echoPreset').onchange=()=>requestEcho($('echoPreset').value);
    $('echoAny').onclick=()=>{s.other=false;renderEcho()};
    $('echoOther').onclick=()=>{s.other=true;renderEcho()};
    const watcher=new IntersectionObserver(([e])=>{
      s.visible=e.isIntersecting;
      if(s.visible&&!s.key)requestEcho($('echoPreset').value);
    },{rootMargin:'240px'});
    watcher.observe($('echoes'));
  }else if(s.key&&s.visible)requestEcho(s.key,true);
  else if(!s.visible)s.key=null;
}
function openEcho(fid,start,fromMatch=false){
  const key=fid+':'+start,select=$('echoPreset');
  select.querySelector('[data-custom]')?.remove();
  if(![...select.options].some(o=>o.value===key)){
    const opt=new Option(pretty(archive.files[fid].epoch+start),key);
    opt.dataset.custom='';select.add(opt);
  }
  select.value=key;
  if(!fromMatch){
    echoState.other=false;
    selectTool('echoes');
  }
  requestEcho(key);
}
async function requestEcho(key,refresh=false){
  if(!key)return;
  const s=echoState,ticket=++s.ticket;
  const [fid,start]=key.split(':');

  $('echoHint').textContent=s.reviewed.get(key)?.hint||'';
  s.key=key;
  if(!refresh){
    s.data=null;
    if(stream.getAttribute('src')?.includes('/projects/hamilton/assets/echo-'))stopStream();
    $('echoResults').hidden=true;
    $('echoes').setAttribute('aria-busy','true');
    $('echoNote').textContent='Comparing three-second recordings…';
  }
  try{
    const data=await forestArchive.query('echo',{fid:+fid,start:+start});
    if(ticket!==s.ticket)return;
    $('echoes').setAttribute('aria-busy','false');
    s.data=data;
    renderEcho(refresh?s.selected:null);
  }catch{
    if(ticket!==s.ticket)return;
    $('echoes').setAttribute('aria-busy','false');
    const retry=el('button','Try again ↻');
    retry.onclick=()=>requestEcho(key);
    $('echoNote').replaceChildren('Couldn’t compare these recordings. ',retry);
  }
}
function renderEcho(previous){
  const s=echoState,d=s.data;
  $('echoAny').setAttribute('aria-pressed',!s.other);
  $('echoOther').setAttribute('aria-pressed',s.other);
  if(!d)return;
  const results=s.other?d.different:d.nearest;
  const time=r=>archive.files[r.fid].epoch+r.start;
  const date=r=>Math.floor(time(r)/86400);
  const sourceDay=date(d.seed), slots=Object.values(results).filter(r=>archive.files[r.fid]).sort((a,b)=>time(a)-time(b));
  $('echoResults').hidden=!slots.length;
  if(!slots.length){
    $('echoNote').textContent=d.reviewed?'No reviewed match above the cutoff. Try another starting clip.':'No match on another date. Try a different starting clip.';
    return;
  }
  const peak=slots.reduce((a,b)=>a.score>b.score?a:b);
  const plot=$('echoPlot'),first=days[0],last=days.at(-1);
  const count=last-first+1,step=100/count;
  const lo=Math.min(0,Math.floor(Math.min(...slots.map(r=>r.score))*2)/2);
  const top=v=>(1-v)*100/(1-lo)+'%';
  $('echoNote').textContent=d.reviewed?
    fmt(d.count)+' reviewed clips compared · '+slots.length+' dates with a match'+(echoCopy(d.seed)?'':' · Unreviewed starting clip'):
    fmt(d.count)+' bird clips compared · Includes unreviewed audio and faint calls';
  plot.replaceChildren();
  for(let i=lo;i<=1;i+=.5){
    const tick=el('div',undefined,'gridline');
    tick.style.top=top(i);
    tick.append(el('small',i.toFixed(1)));plot.append(tick);
  }
  const marker=el('span',undefined,'echoMarker');
  marker.style.left=((sourceDay-first+.5)*step)+'%';
  marker.title='Original · '+dayText(sourceDay);plot.append(marker);
  function play(r,next=null){
    playWindow(archive.files[r.fid],[r.fid,r.start],r.name,pretty(time(r)),3,next,
      echoCopy(r)?echoPath(r)+'.mp3':null);
  }
  function audio(id,tag,r){
    const b=$(id),main=el('span'),badge=el('i');
    badge.innerHTML=icon(true,16);
    main.append(el('small',tag,'eyebrow'),el('strong',r.name),el('span',pretty(time(r))));
    b.replaceChildren(badge,main);
    if(echoCopy(r)){
      const spec=el('img');
      spec.alt='Three-second spectrogram for '+r.name;
      spec.src=echoPath(r)+'.webp';
      const plot=el('span',undefined,'echoSpectrum');
      plot.dataset.clip=echoPath(r)+'.mp3';
      plot.append(spec);
      b.append(plot);
    }
    b.onclick=()=>play(r);
  }
  audio('echoSeed','Original',d.seed);
  function select(r){
    if(stream.getAttribute('src')?.includes('/projects/hamilton/assets/echo-')&&s.selected!==date(r))stopStream();
    const index=slots.indexOf(r);
    s.selected=date(r);
    [...plot.querySelectorAll('button')].forEach((b,i)=>{
      b.tabIndex=index===i?0:-1;b.setAttribute('aria-pressed',index===i);
    });
    $('echoScore').replaceChildren(el('b',r.score.toFixed(3)),el('small','similarity'));
    audio('echoMatch',r===peak?'Closest match':'Selected day',r);
    $('echoPair').onclick=()=>play(d.seed,()=>play(r));
    $('echoPrev').disabled=!index;
    $('echoNext').disabled=index===slots.length-1;
    $('echoPrev').onclick=()=>select(slots[index-1]);
    $('echoNext').onclick=()=>select(slots[index+1]);
    $('echoBest').disabled=r===peak;
    $('echoBest').onclick=()=>select(peak);
    $('echoFollow').onclick=()=>openEcho(r.fid,r.start,true);
  }
  slots.forEach((r,i)=>{
    const b=el('button'),dot=el('i');
    b.style.left=((date(r)-first)*step)+'%';b.style.width=step+'%';
    b.style.setProperty('--y',top(r.score));
    b.title=pretty(time(r))+' · '+r.name+' · '+r.score.toFixed(3);
    b.setAttribute('aria-label',b.title);
    b.onfocus=b.onclick=()=>select(r);
    b.onkeydown=e=>{
      const next=i+({ArrowLeft:-1,ArrowRight:1}[e.key]||0);
      if(next!==i&&slots[next]){e.preventDefault();plot.querySelectorAll('button')[next].focus({preventScroll:true})}
    };
    b.append(dot);plot.append(b);
  });
  $('echoDates').replaceChildren(el('span',dayText(first)),el('span','◆ Original · 2026','echoKey'),el('span',dayText(last)));
  select(slots.find(r=>date(r)===previous)||peak);
}
