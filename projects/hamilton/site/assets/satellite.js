// Local 10 m pixels. Coordinates and label anchors share the image's projected grid.
(()=>{
  if(typeof window==='undefined')return;
  const geo=window.meadowMap;
  const src=key=>window.forestAssets?.[key]||'/projects/hamilton/assets/'+key+'.webp';
  const launch=document.createElement('button');
  launch.className='findSite';
  const home=document.querySelector('.hero');
  if(home){
    const atlas=document.getElementById('atlas');
    atlas.classList.add('located');
    atlas.querySelector('.measure').insertAdjacentHTML('beforebegin','<div class="eyebrow">One recorder &nbsp; / &nbsp; Wet Meadow</div>');
    const view=document.createElement('figure');
    view.className='localMap';
    view.innerHTML='<img alt="Satellite view of McMaster Forest and western Hamilton, Ontario. The circle identifies the approximate recording area.">'+
      '<span class="localMarker"><span>McMaster Forest<small>Approx. study area</small></span></span>'+
      '<span class="localCity">Hamilton</span><span class="localBay">Hamilton Harbour</span>'+
      '<figcaption>Modified Copernicus Sentinel data · 2024</figcaption>';
    const terrain=view.querySelector('img');
    terrain.onload=()=>view.classList.add('ready');
    terrain.loading='lazy';terrain.fetchPriority='low';terrain.src=src('meadow-header');
    launch.innerHTML='Expand map <span aria-hidden="true">↗</span>';
    view.append(launch);
    atlas.prepend(view);
    // Keep labels attached to their projected pixels at every crop.
    const layout=()=>{
      const w=view.clientWidth,h=view.clientHeight;
      const scale=Math.max(1.34*w/geo.width,1.12*h/geo.height);
      const [cx,cy]=geo.reference;
      const ox=Math.min(0,Math.max(w-geo.width*scale,w*.34-cx*scale));
      const oy=Math.min(0,Math.max(h-geo.height*scale,h*.5-cy*scale));
      Object.assign(terrain.style,{width:geo.width*scale+'px',height:geo.height*scale+'px',left:ox+'px',top:oy+'px'});
      const marker=view.querySelector('.localMarker');
      marker.style.width=Math.max(30,94*scale)+'px';
      marker.style.left=ox+cx*scale+'px';marker.style.top=oy+cy*scale+'px';
      for(const [selector,name] of [['.localCity','Hamilton'],['.localBay','Hamilton Harbour']]){
        const label=view.querySelector(selector);
        const [,a,b]=geo.labels.find(place=>place[0]===name);
        const x=ox+a*scale,y=oy+b*scale;
        label.style.left=x+'px';label.style.top=y+'px';
        label.hidden=x>w-72||y<30||y>h-64;
      }
    };
    new ResizeObserver(layout).observe(view);layout();
  }else{
    launch.innerHTML='<i></i>Satellite view';
    launch.firstChild.style.backgroundImage='url('+src('meadow-small')+')';
    document.querySelector('.audition').after(launch);
  }
  launch.setAttribute('aria-haspopup','dialog');
  const dialog=document.createElement('dialog');
  dialog.className='sat';dialog.setAttribute('aria-labelledby','siteName');
  dialog.innerHTML=`<div class="satTop"><div><span class="eyebrow">Hamilton, Ontario &nbsp; / &nbsp; HNCSW7</span><h2 id="siteName">McMaster Forest</h2></div>
    <button class="exitSat" aria-label="Close satellite view" autofocus>×</button></div>
    <div class="satMap" tabindex="0" role="region" aria-label="Satellite map of McMaster Forest west of Hamilton. Drag or use arrow keys to pan, plus and minus to zoom.">
    <div class="land"><img alt=""><img alt=""></div><div class="places"></div>
    <div class="siteCircle"><span>McMaster Forest</span></div>
    <span class="north">↑ N</span><span class="ruler"></span><span class="waitMap">Loading satellite image…</span></div>
    <div class="satTools"><div><button data-view="0">Region</button><button data-view="1">Valley</button><button data-view="2">Forest</button></div>
    <div><button class="grade" aria-pressed="false">Natural colour</button>
    <button class="out" aria-label="Zoom out">−</button><button class="in" aria-label="Zoom in">+</button></div></div>
    <p>Wet Meadow sits within this patch of woods and open fields. The ring marks the <a href="https://prod-ms-be.lib.mcmaster.ca/server/api/core/bitstreams/d6d5c40e-2e6a-4b27-a698-f97c83a832a4/content#page=25" target="_blank" rel="noopener">forest study area</a>. The microphone’s exact location is unknown.</p>
    <small>Contains modified <a href="https://dataspace.copernicus.eu/data-collections/copernicus-sentinel-missions/sentinel-2" target="_blank" rel="noopener">Copernicus Sentinel data (2024)</a> · 17 Oct · 10 m pixels. Near-infrared light brings out vegetation in teal. Buildings and bare ground tend toward gold.</small>`;
  document.body.append(dialog);
  const q=s=>dialog.querySelector(s),map=q('.satMap'),land=q('.land'),ring=q('.siteCircle');
  const [dusk,day]=land.children;
  const places=geo.labels.map(([name,x,y])=>{
    const node=document.createElement('span');
    node.textContent=name;q('.places').append(node);return {x,y,node};
  });
  const [cx,cy]=geo.reference;
  let x=cx,y=cy,z=1,minimum,frame,preset=0;
  const clamp=(a,lo,hi)=>Math.max(lo,Math.min(hi,a));
  const controls=[...dialog.querySelectorAll('[data-view]')];
  function paint(){
    const w=map.clientWidth,h=map.clientHeight;
    minimum=Math.max(w/geo.width,h/geo.height);
    z=clamp(z,minimum,Math.max(4,minimum));
    const dx=clamp(w*.5-x*z,w-geo.width*z,0),dy=clamp(h*.5-y*z,h-geo.height*z,0);
    x=(w*.5-dx)/z;y=(h*.5-dy)/z;
    land.style.transform='translate('+dx+'px,'+dy+'px) scale('+z+')';
    const pin=(node,a,b)=>{node.style.left=(dx+a*z)+'px';node.style.top=(dy+b*z)+'px'};
    pin(ring,cx,cy);
    const diameter=Math.max(30,94*z);
    ring.style.width=diameter+'px';
    const occupied=[[dx+cx*z-86,dy+cy*z-22,dx+cx*z+86,dy+cy*z+Math.min(74,diameter/2)+35]];
    for(const place of places){
      const {node,x:a,y:b}=place;
      const l=dx+a*z,t=dy+b*z,side=node.textContent.length*4.35;
      node.hidden=l-side<8||l+side>w-8||t<40||t>h-40||occupied.some(([u,v,r,s])=>l+side>u&&l-side<r&&t+14>v&&t-14<s);
      if(!node.hidden){occupied.push([l-side,t-14,l+side,t+14]);pin(node,a,b)}
    }
    const scale=[5000,2000,1000,500,200,100,50].find(m=>m*z/geo.resolution<Math.min(145,w*.28))||50;
    q('.ruler').textContent=scale>=1000?scale/1000+' km':scale+' m';
    q('.ruler').style.width=scale*z/geo.resolution+'px';
    controls.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===preset)));
    q('.out').disabled=z<=minimum+.001;q('.in').disabled=z>=3.999;
  }
  function move(tx,ty,tz,animate=true){
    cancelAnimationFrame(frame);
    if(!animate||document.documentElement.classList.contains('still')){
      x=tx;y=ty;z=tz;paint();return;
    }
    const initial=[x,y,z],start=performance.now();
    function step(now){
      const t=clamp((now-start)/760,0,1),u=1-(1-t)**4;
      z=initial[2]*Math.pow(tz/initial[2],u);
      x=initial[0]+(tx-initial[0])*u;y=initial[1]+(ty-initial[1])*u;
      paint();if(t<1)frame=requestAnimationFrame(step);
    }
    frame=requestAnimationFrame(step);
  }
  function view(i,animate=true){
    preset=i;
    const w=map.clientWidth,h=map.clientHeight;
    const scale=Math.max(w/geo.width,h/geo.height);
    if(i===0)move(Math.min(geo.width/2,cx+w*(w<400?.19:.24)/scale),cy-135,scale,animate);
    else move(cx,cy,clamp(Math.min(w,h)/(i===1?760:204),scale,4),animate);
  }
  controls.forEach((b,i)=>b.onclick=()=>view(i));
  function zoom(factor){preset=-1;move(x,y,clamp(z*factor,minimum,4))}
  q('.out').onclick=()=>zoom(.6);q('.in').onclick=()=>zoom(1.7);
  const grade=q('.grade');
  grade.onclick=()=>{
    if(!day.hasAttribute('src'))day.src=src('meadow-day');
    const on=grade.getAttribute('aria-pressed')!=='true';
    grade.setAttribute('aria-pressed',on);day.style.opacity=on?1:0;
  };
  const pointers=new Map();
  function center(){
    const [a,b]=[...pointers.values()];
    if(!b)return [a.x,a.y,0];
    return [(a.x+b.x)/2,(a.y+b.y)/2,Math.hypot(a.x-b.x,a.y-b.y)];
  }
  map.onpointerdown=e=>{
    cancelAnimationFrame(frame);
    map.setPointerCapture(e.pointerId);pointers.set(e.pointerId,e);
  };
  map.onpointermove=e=>{
    if(!pointers.has(e.pointerId))return;
    const [ax,ay,d]=center();
    pointers.set(e.pointerId,e);
    const [bx,by,d2]=center(),rect=map.getBoundingClientRect();
    const next=clamp(d?z*d2/d:z,minimum,4);
    preset=-1;
    x+=(ax-rect.left-rect.width/2)/z-(bx-rect.left-rect.width/2)/next;
    y+=(ay-rect.top-rect.height/2)/z-(by-rect.top-rect.height/2)/next;
    z=next;paint();
  };
  map.onpointerup=map.onpointercancel=map.onlostpointercapture=e=>pointers.delete(e.pointerId);
  map.onkeydown=e=>{
    const dx={ArrowLeft:-1,ArrowRight:1}[e.key],dy={ArrowUp:-1,ArrowDown:1}[e.key];
    if(dx||dy){preset=-1;move(x+(dx||0)*60/z,y+(dy||0)*60/z,z,false)}
    else if(e.key==='+'||e.key==='=')zoom(1.7);
    else if(e.key==='-')zoom(.6);
    else return;
    e.preventDefault();
  };
  new ResizeObserver(()=>{if(dialog.open)preset>=0?view(preset,false):paint()}).observe(map);
  land.style.width=geo.width+'px';land.style.height=geo.height+'px';
  dusk.onload=()=>q('.waitMap').hidden=true;
  day.onerror=dusk.onerror=()=>{q('.waitMap').hidden=false;q('.waitMap').textContent='Image unavailable'};
  launch.onclick=()=>{
    if(!dusk.hasAttribute('src'))dusk.src=src('meadow-dusk');
    dialog.showModal();view(0,false);
  };
  q('.exitSat').onclick=()=>dialog.close();
  dialog.onclose=()=>{
    pointers.clear();cancelAnimationFrame(frame);
    if(location.hash==='#satellite')history.replaceState(history.state,'',location.href.split('#')[0]);
  };
  function openFromLink(){
    if(location.hash==='#satellite'&&!dialog.open)launch.click();
  }
  window.addEventListener('hashchange',openFromLink);
  openFromLink();
  dialog.onclick=e=>{if(e.target===dialog)dialog.close()};
})();
