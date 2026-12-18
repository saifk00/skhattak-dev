/* Shared by the field journal and the live archive. Baseline content works without motion. */
(() => {
  if (typeof window === 'undefined') return;
  const root = document.documentElement;
  const mast = document.querySelector('.hero,#hero,.banner');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const media = window.forestAssets || {};
  const src = name => media[name] || '/projects/hamilton/assets/'+name+'.webp';
  const key = 'hamilton-pause-motion';
  let paused = reduced.matches, onscreen = true, request, last=0, seconds=0;
  try { paused ||= localStorage.getItem(key)==='yes' } catch {}
  root.classList.toggle('still',paused);
  const page = document.body.dataset.page || 'journal';
  let variant = {journal:'journal',day:'night',highlights:'dusk',migration:'noon'}[page];
  const create = (tag,cls,parent) => {
    const node=document.createElement(tag);
    node.className=cls;parent.append(node);return node;
  };
  const backdrop=create('div','woodland',mast);
  backdrop.setAttribute('aria-hidden','true');
  const scene=create('div','scene',backdrop);
  const sky=create('div','depthPlane sky',scene);
  create('i','starfield',scene);
  const canvas=create('canvas','air',scene);
  canvas.width=1600;canvas.height=469;
  const ctx=canvas.getContext('2d');
  const layer=(name,cls,parent=scene)=>{
    const img=create('img',cls,parent);
    img.alt='';img.src=src(name);return img;
  };
  const valley=layer('valley','valley');
  const mist=layer('mist','stratum');
  const trees=layer('trees','trees');
  layer('mist','veil');
  const front=create('div','depthPlane branch',scene);
  const control=create('button','ambience',mast);
  control.type='button';
  const ease='cubic-bezier(.18,.77,.25,1)';
  const running=new Set();
  function move(node,frames,duration=640,delay=0){
    if(!node || paused || !node.animate)return;
    const anim=node.animate(frames,{duration,delay,easing:ease,fill:'backwards'});
    running.add(anim);
    anim.onfinish=anim.oncancel=()=>running.delete(anim);
  }
  let changing=0,desired=variant;
  async function landscape(next){
    desired=next;
    const id=++changing;
    const skyImage=new Image(),subject=new Image();
    skyImage.src=src((next==='journal'?'night':next)+'-sky');
    const animal=next!=='journal'&&next!=='noon';
    if(animal)subject.src=src((next==='night'?'dusk':next)+'-near');
    try {
      await Promise.all([skyImage,valley,trees,mist,...(animal?[subject]:[])].map(img=>img.decode()));
    } catch { if(id===changing)desired=null;return }
    if(id!==changing)return;
    const previous=sky.lastElementChild;
    skyImage.alt='';sky.append(skyImage);
    if(previous){
      move(skyImage,[{opacity:0},{opacity:1}],1000);
      setTimeout(()=>previous.remove(),1050);
    }
    const old=front.lastElementChild;
    if(old){
      old.style.opacity=0;
      move(old,[{opacity:1},{opacity:0}],390);
      setTimeout(()=>old.remove(),420);
    }
    if(animal){
      subject.alt='';subject.className='subject';front.append(subject);
      move(subject,[{opacity:0},{opacity:1}],previous?560:800,previous?180:60);
    }
    front.classList.toggle('owl',next==='dusk'||next==='night');
    if(previous && next==='noon'){
      seconds=0;
      move(canvas,[{opacity:0},{opacity:1}],820,100);
    }
    variant=next;
    backdrop.classList.add('ready');mast.classList.add('enhanced');
    paintSky();sync();
  }

  // Small silhouettes cross the valley on staggered wingbeats, with gliding intervals.
  const formation=[[0,0,1],[-106,45,.79],[-225,83,.72],[-332,103,.56],[-135,-46,.73],[-250,-89,.55],[-390,-93,.44]];
  function bird(x,y,size,t,index){
    const glide=Math.min(1,Math.max(0,.7+Math.sin(t*1.14+index*.46)));
    const angle=Math.sin(t*(10.2+index*.11)+index*2.4)*glide;
    const lift=angle*16+6;
    ctx.save();ctx.translate(x,y-angle*1.3);ctx.scale(size,size);
    ctx.fillStyle='#10232e';
    ctx.beginPath();
    ctx.moveTo(-11,-1);ctx.lineTo(-6,0);
    ctx.quadraticCurveTo(0,-3,6,-.6);
    ctx.lineTo(13,-1.2);ctx.quadraticCurveTo(16,-3,18,-.6);
    ctx.lineTo(14,.2);ctx.lineTo(6,1);
    ctx.quadraticCurveTo(0,4,-7,1);ctx.lineTo(-12,2);ctx.fill();
    for(const side of [-1,1]){
      ctx.save();ctx.scale(side,1);
      const span=(side<0?33:24)-Math.abs(angle)*5;
      const tip= -lift+side*5+3*glide*Math.sin(t*10+index*2.4+.6);
      ctx.beginPath();ctx.moveTo(-3,0);
      ctx.quadraticCurveTo(span*.34,-lift*.78-3,span*.53,tip*.9-1);
      ctx.lineTo(span,tip);
      ctx.quadraticCurveTo(span*.47,tip+4,2,2);ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }
  function paintSky(){
    ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,1600,469);
    ctx.setTransform(1600/2070,0,0,469/607,-930*1600/2070,0);
    const t=seconds;
    if(variant==='noon'||variant==='journal'){
      const start=variant==='journal'?2115:2200;
      const travel=(start-1300+t*38)%2000;
      const x=1300+travel;
      ctx.globalAlpha=Math.min(1,travel/420,(2000-travel)/280);
      formation.forEach(([dx,dy,k],i)=>{
        const a=x+dx;
        bird(a,304+dy-0.075*(x-start)+Math.sin(t*.85+i*.8)*7,k*(variant==='journal'?.94:1.35),t,i);
      });
      ctx.globalAlpha=1;
    }
    if(variant==='morning'||variant==='noon')return;
    for(let i=0;i<58;i++){
      const x=1290+(i*731.51)%1620,y=20+(i*197.71)%402;
      if(Math.hypot(x-2130,y-316)<184)continue;
      const a=.5+.5*Math.cos(t*(.7+i%5*.24)+i*17);
      ctx.globalAlpha=.16+.78*a;
      ctx.fillStyle='#ffefc9';
      ctx.beginPath();ctx.arc(x,y,.8+1.6*a,0,Math.PI*2);ctx.fill();
      if(i%7===0&&a>.72){
        ctx.globalAlpha=(a-.72)*1.35;
        ctx.fillRect(x-.7,y-8,1.4,16);ctx.fillRect(x-6,y-.7,12,1.4);
      }
    }
    ctx.globalAlpha=1;
  }
  function tick(now){
    if(!last)last=now;
    if(now-last>=1000/30){
      seconds+=Math.min(.1,(now-last)/1000);last=now;
      paintSky();
    }
    request=requestAnimationFrame(tick);
  }
  function depth(){
    if(!onscreen)return;
    const y=paused?0:Math.max(0,-mast.getBoundingClientRect().top);
    sky.style.transform='translateY('+y*.21+'px)';
    canvas.style.transform='translateY('+y*.21+'px)';
    valley.style.transform='translateY('+y*.095+'px)';
    trees.style.transform='translateY('+y*.025+'px)';
    front.style.transform=trees.style.transform;
  }
  function sync(){
    cancelAnimationFrame(request);last=0;
    const sleeping=!onscreen||document.hidden;
    backdrop.classList.toggle('asleep',sleeping);
    if(!paused&&!sleeping&&variant!=='morning')request=requestAnimationFrame(tick);
    depth();
  }
  function setPaused(value){
    paused=value;root.classList.toggle('still',value);
    if(paused)running.forEach(a=>a.cancel());
    control.innerHTML='<svg viewBox="0 0 12 12" aria-hidden="true" fill="currentColor"><path d="'+
      (value?'M2 1L11 6L2 11Z':'M2 1H5V11H2ZM7 1H10V11H7Z')+'"/></svg>'+
      (value?'Enable motion':'Pause motion');
    sync();
  }
  control.onclick=()=>{
    setPaused(!paused);
    try {localStorage.setItem(key,paused?'yes':'no')} catch {}
  };
  reduced.addEventListener('change',e=>{
    let value=e.matches;
    try { value ||= localStorage.getItem(key)==='yes' } catch {}
    setPaused(value);
  });
  document.addEventListener('visibilitychange',sync);
  window.addEventListener('scroll',depth,{passive:true});
  new IntersectionObserver(entries=>{onscreen=entries[0].isIntersecting;sync()}).observe(backdrop);
  setPaused(paused);landscape(variant);

  // An element is introduced only the first time it comes into view.
  const rise=[{opacity:0,transform:'translateY(16px)'},{opacity:1,transform:'translateY(0)'}];
  const sweep=[{clipPath:'inset(0 100% 0 0)'},{clipPath:'inset(0 0% 0 0)'}];
  const grow=[{transform:'scaleY(.03)',opacity:.25},{transform:'scaleY(1)',opacity:1}];
  const fade=[{opacity:.12},{opacity:1}];
  const done=new Set();
  const jobs=new Map();
  const observer=new IntersectionObserver(entries=>{
    for(const entry of entries){
      if(!entry.isIntersecting)continue;
      const node=entry.target;
      observer.unobserve(node);
      const pending=jobs.get(node);jobs.delete(node);
      pending?.forEach(run=>run());
    }
  },{rootMargin:'0px 0px 18px 0px'});
  function introduce(selector,child,frames=rise,duration=670,step=80,delay=0,repeat=false){
    const node=document.querySelector(selector),id=selector+' '+child;
    if(!node||(!repeat&&done.has(id)))return;
    const targets=()=>child?[...node.querySelectorAll(child)]:[node];
    if(!targets().length)return;
    const run=()=>{
      done.add(id);
      const items=targets();
      items.forEach((item,i)=>{
        if(frames===grow)item.style.transformOrigin='bottom';
        move(item,frames,duration,delay+i*Math.min(step,470/items.length));
      });
    };
    if(repeat && done.has(id)){run();return}
    if(!jobs.has(node)){
      jobs.set(node,new Map());
      observer.observe(node);
    }
    jobs.get(node).set(id,run);
  }
  function charts(kind){
    const study=kind==='study',compare=kind==='compare';
    introduce('#studyMenu','a',rise,640,66,250);
    introduce('#panorama','canvas',sweep,1100);
    introduce('#ridges','.ridge svg',sweep,840,68,0,kind==='ridges');
    introduce('#dawnPlot','.dawnDay',fade,530,35);
    introduce('#teasers','a',rise,600,65);
    introduce('#calendar','span',grow,520,18);
    introduce('#shifts','.shiftRow i',sweep,740,36,0,compare);
    introduce('#duet','.skyline i',grow,610,16,0,compare);

    introduce('#evidence','.raster>div',sweep,660,60,0,study);
    introduce('#evidence','.bars span',grow,620,18,0,study);

    introduce('#evidence','.dotGrid',sweep,710,0,0,study);
    introduce('#map','',sweep,840);
  }
  const audition=mast.querySelector('.audition');
  const target=audition.dataset.target;
  let caption='the coyotes';
  const time=target?create('small','',audition):null;
  if(target)audition.querySelector('i').innerHTML='<svg viewBox="0 0 50 50" aria-hidden="true"><circle cx="25" cy="25" r="23" pathLength="100" stroke="currentColor" stroke-width="2" fill="none" stroke-dasharray="100" stroke-dashoffset="100"/></svg>';
  const ring=audition.querySelector('circle');
  if(target)audition.onclick=()=>{
    const player=document.getElementById(target);
    (player.querySelector('.go')||player).click();
  };
  const trail=(direction=1)=>[
    {opacity:.1,transform:'translateX('+Math.sign(direction)*24+'px)'},
    {opacity:1,transform:'translateX(0)'}
  ];
  // One line moves between recordings. It retains its place when the axis resizes.
  for(const group of document.querySelectorAll('#chapters,.tabs,#studyMenu')){
    group.classList.add('tracked');
    const align=()=>{
      const active=group.querySelector('[aria-pressed=true],[aria-current=step]');
      if(!active)return;
      group.style.setProperty('--len',active.offsetWidth+'px');
      group.style.setProperty('--x',active.offsetLeft+'px');
      group.style.setProperty('--y',active.offsetTop+active.offsetHeight-2+'px');
    };
    new ResizeObserver(align).observe(group);
    new MutationObserver(align).observe(group,{childList:true,subtree:true,attributes:true,attributeFilter:['aria-pressed','aria-current']});
    align();
  }
  const intro=mast.querySelectorAll('.label,.eyebrow,h1,p,.audition');
  intro.forEach((node,i)=>move(node,rise,i===1?1040:820,100+i*140));
  for(const section of document.querySelectorAll('.section,.story,#patterns')){
    const heading=section.querySelector('.heading,h2');
    if(heading){
      const selector=section.id?'#'+section.id:'.story';
      introduce(selector,heading.matches('.heading')?'.heading':'h2');
    }
  }
  introduce('#stories','.tabs button',rise,690,100,230);
  introduce('.story','.player',rise,800,0,300);
  introduce('#listening','.tapeTitle',rise,720,0,280);
  charts();
  window.archiveMotion={
    charts,
    elapsed(now,total){
      if(!ring||!total)return;
      const value=Math.ceil(Math.max(0,total-now));
      const label=Math.floor(value/60)+':'+String(value%60).padStart(2,'0');
      if(label!==time.textContent)time.textContent=label;
      ring.setAttribute('stroke-dashoffset',100-100*Math.min(1,now/total));
    },
    caption(label){
      caption=label;audition.disabled=false;
      audition.querySelector('span').textContent='Listen to '+label;
    },
    listening(playing,loading=false){
      audition.classList.toggle('active',playing);
      audition.querySelector('span').textContent=playing?'Pause '+caption:loading?'Loading…':'Listen to '+caption;
    },
    index(){
      introduce('#atlas','.measure',rise,850,0,160);
      introduce('#atlas','.ledger',sweep,1300,0,190);
    },
    scene(name,delta){
      if(name===desired)return;
      landscape(name);
      ['h1','#hook','#title','#stamp'].forEach((selector,i)=>move(document.querySelector(selector),trail(delta),690,i%2*80));
    },
    reel(host,change){
      introduce('#'+host.id,'.tape svg,.tape img',sweep,change?540:1060,0,change?0:220,change);
    },
    story(){
      ['#storyStamp','#storyTitle','#storyLead','#explain'].forEach((selector,i)=>move(document.querySelector(selector),rise,510,i*45));
      charts('study');
    },
    refresh(selector){move(document.querySelector(selector),fade,420)}
  };
  if(page==='journal'){
    window.archiveMotion.index();
    window.archiveMotion.elapsed(0,12);
  }
})();
