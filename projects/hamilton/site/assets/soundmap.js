'use strict';
let mountedMap;
async function mapIndex(){
  const response=await fetch('/projects/hamilton/data/map-index.json');
  if(!response.ok)throw Error('Map index unavailable');
  const source=await response.json();
  for(const [id,f] of Object.entries(source.files)){
    f.id=id;
    f.epoch=Date.parse(f[0]+'Z')/1000;
  }
  return source;
}
async function showSoundMap(){
  if(mountedMap)return;
  mountedMap=true;
  try{
    const [response,source]=await Promise.all([fetch('/projects/hamilton/assets/soundmap.json'),archive||mapIndex()]);
    if(!response.ok)throw Error('Map unavailable');
    const data=await response.json();
    if(data.points.some(([id,start,,,t])=>source.files[id]?.epoch+start!==t))
      throw Error('Map does not match this archive');
    $('mapState').hidden=true;
    $('soundSpace').hidden=false;
    mountMap(data,source);
  }catch(error){
    mountedMap=false;
    $('soundSpace').hidden=true;
    $('mapState').hidden=false;
    $('mapState').textContent='Could not load the map. ';
    const retry=el('button','Try again');
    retry.onclick=showSoundMap;
    $('mapState').append(retry);
    console.warn(error);
  }
}

function mountMap({points,names,days:coverage,agree,mapAgree,cap,sampleCopies=[],listeningHints={}},source){
  // Layout coordinates come from a three-dimensional, cosine UMAP. Camera
  // transforms are rigid and uniform. Neighbours are searched before projection.
  const canvas=$('cloud'),ctx=canvas.getContext('2d');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const palette=['#83e4d0','#ff866f','#d0a5ff','#7ab9ff','#ffda70','#ffa7cc',
    '#efa663','#b7e268','#5cd7f6','#9894ff','#d9d4b4','#e580bc',
    '#f7f496','#ff9946','#cde8ff','#6ac88c','#e9b98b'];
  const additions=new Set(sampleCopies);
  const hours=['#9385ee','#ffbb78','#fce779','#79d6c4','#68a7ec'];
  const monthNames=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const months=['#9a88e9','#7da5fa','#71badf','#82cfe8','#72dbbb','#bddd7d','#ffda72','#ffa062','#fb869c','#bf99f5','#89a9ff','#e2dcff'];
  const byLabel=names.map(()=>[]);
  const examples=new Map(source.echoPicks.map(p=>[echoKey(p),p]));
  const key=i=>points[i][0]+':'+points[i][1];
  const example=i=>examples.get(key(i));
  const first=points.findIndex((_,i)=>example(i)?.order===0);
  let selected=Math.max(first,0),hover=-1,focus=-1,paint='bird',width=0,height=0;
  let frame=0,spin=false,inView=false,last=0,flight=null,initial=true;
  const clamp=(v,l,h)=>Math.min(h,Math.max(l,v));
  const camera={yaw:0,pitch:0,x:0,y:0,z:0,zoom:1};
  const home={...camera};
  function turn(x,y,z,a,b){
    const u=x*Math.cos(a)+z*Math.sin(a),v=z*Math.cos(a)-x*Math.sin(a);
    return [u,y*Math.cos(b)-v*Math.sin(b),y*Math.sin(b)+v*Math.cos(b)];
  }
  const dots=points.map((r,i)=>{
    byLabel[r[2]].push(i);
    const [u,v,z]=turn(r[5],r[6],r[7],1.594,-1.502);
    const t=new Date(r[4]*1000),h=t.getUTCHours();
    return {i,bird:r[2],hour:h<5?0:h<9?1:h<15?2:h<19?3:4,month:t.getUTCMonth(),
      x:u*Math.cos(0.45)-v*Math.sin(0.45),y:u*Math.sin(0.45)+v*Math.cos(0.45),z,
      sx:0,sy:0,depth:0};
  });
  const median=a=>a.sort((a,b)=>a-b)[Math.floor(a.length/2)];
  const centers=byLabel.map(ids=>{
    const c={};
    for(const k of ['x','y','z'])c[k]=median(ids.map(i=>dots[i][k]));
    return c;
  });
  let lowX=Infinity,highX=-Infinity,lowY=Infinity,highY=-Infinity;
  for(const d of dots){
    lowX=Math.min(lowX,d.x); highX=Math.max(highX,d.x);
    lowY=Math.min(lowY,d.y); highY=Math.max(highY,d.y);
  }
  const baseX=(lowX+highX)/2,baseY=(lowY+highY)/2;
  for(const d of [...dots,...centers]){d.x-=baseX;d.y-=baseY}
  let scale=1;
  const color=d=>(paint==='bird'?palette:paint==='hour'?hours:months)[d[paint]];
  // A moving mouse only changes the ring and tooltip. Keep both above the
  // canvas so moving between clips never repaints the whole point cloud.
  const ring=document.createElement('div');
  ring.setAttribute('aria-hidden','true');
  ring.style.cssText='position:absolute;pointer-events:none;top:-7px;left:-7px;width:14px;height:14px;box-sizing:border-box;border:1.4px solid white;border-radius:50%;box-shadow:0 0 0 1px #07151faa;background:radial-gradient(circle,white 2.5px,transparent 3px)';
  ring.hidden=true;
  canvas.after(ring);
  function moveRing(){
    ring.hidden=hover<0;
    if(hover>=0)ring.style.transform='translate('+dots[hover].sx+'px,'+dots[hover].sy+'px)';
  }
  // Buckets span one hit radius. Reuse storage on every camera change.
  const hitRadius=18;
  let columns,rows,heads,gridDirty=true;
  const next=new Int32Array(dots.length);
  function schedule(){if(!frame&&width&&inView)frame=requestAnimationFrame(draw)}
  function draw(now){
    frame=0;
    if(!width||!inView)return;
    if(flight){
      const t=clamp((now-flight.start)/flight.ms,0,1),s=t*t*(3-2*t);
      for(const k in flight.to)camera[k]=flight.from[k]*(1-s)+flight.to[k]*s;
      if(t===1)flight=null;
    }else if(spin)camera.yaw+=Math.min(48,now-last)*.00016;
    last=now;
    const {yaw,pitch,zoom}=camera;
    const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
    function project(d){
      const x=d.x-camera.x,y=d.y-camera.y,z=d.z-camera.z;
      const v=z*cy-x*sy;
      d.depth=y*sp+v*cp;
      const k=scale*zoom*8/(8-d.depth);
      d.sx=width/2+(x*cy+z*sy)*k;d.sy=height/2+(y*cp-v*sp)*k;
    }
    ctx.clearRect(0,0,width,height);
    ctx.globalCompositeOperation='source-over';
    gridDirty=true;
    const size=(width<520?1.05:1.35)*Math.min(2.4,zoom**.42);
    for(const d of dots){
      project(d);
      if(d.sx<-12||d.sy<-12||d.sx>width+12||d.sy>height+12)continue;
      const radius=size*clamp(1+d.depth*.38,.64,1.45);
      ctx.globalAlpha=focus!==-1&&focus!==d.bird ? .043 : clamp(.58+d.depth*.26+zoom*.03,.3,.94);
      ctx.beginPath();
      ctx.arc(d.sx,d.sy,radius,0,2*Math.PI);
      ctx.fillStyle=color(d);
      ctx.fill();
    }
    ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
    const d=dots[selected];
    ctx.lineWidth=1;
    if(zoom>1.6){
      for(const [index] of points[selected][8]){
        const other=dots[index];
        ctx.beginPath();ctx.moveTo(d.sx,d.sy);ctx.lineTo(other.sx,other.sy);
        ctx.strokeStyle='#e9ead944';ctx.stroke();
      }
    }
    // Labels follow robust group centres. Cull collisions as the camera turns.
    const boxes=[];
    ctx.font='12px DM, sans-serif';ctx.textAlign='center';
    centers.forEach(project);
    for(const [i,c] of centers.entries()){
      if((spin||flight||drag)&&i!==d.bird)continue;
      if((focus!==-1&&i!==focus)||(width<525&&i!==d.bird)||zoom>2.1)continue;
      if(c.sx<0||c.sx>width||c.sy<0||c.sy>height)continue;
      const text=names[i],w=ctx.measureText(text).width+12;
      const offset=Math.min(62,scale*zoom*.105+17);
      // Keep captions away from neighbouring groups and the camera controls.
      const space=offset+w/2-12;
      const options=[[0,offset],[0,-offset],[-space,0],[space,0],
        [-space*.72,-offset],[space*.72,offset],[-space*.72,offset],[space*.72,-offset]];
      let best=null;
      for(const [dx,dy] of options){
        const x=clamp(c.sx+dx,8+w/2,width-w/2-8),y=c.sy+dy;
        if(y<53||y>height-35||boxes.some(b=>Math.abs(b.y-y)<20&&Math.abs(b.x-x)<(b.w+w)/2))continue;
        const score=Math.min(...centers.map(p=>Math.hypot(Math.max(0,Math.abs(p.sx-x)-w/2),p.sy-y)));
        if(!best||score>best.score)best={x,y,w,score};
      }
      if(!best||best.score<14)continue;
      boxes.push(best);
      const {x,y}=best;
      const dx=clamp(c.sx,x-w/2+5,x+w/2-5)-c.sx,dy=y-c.sy-5;
      ctx.beginPath();ctx.moveTo(c.sx+dx*.4,c.sy+dy*.4);ctx.lineTo(c.sx+dx*.84,c.sy+dy*.84);
      ctx.lineWidth=.8;ctx.strokeStyle='#bddadd70';ctx.stroke();
      ctx.fillStyle=i===d.bird?'#fff6d8':'#bfd0d1';
      ctx.strokeStyle='#07151f';ctx.lineWidth=4;
      ctx.strokeText(text,x,y);ctx.fillText(text,x,y);
    }
    ctx.beginPath();ctx.arc(d.sx,d.sy,10,0,2*Math.PI);
    ctx.lineWidth=3;ctx.strokeStyle='#07151faa';ctx.stroke();
    ctx.lineWidth=1.4;ctx.strokeStyle='#ffeca8';ctx.stroke();
    ctx.beginPath();ctx.arc(d.sx,d.sy,2.6,0,Math.PI*2);ctx.fillStyle='white';ctx.fill();
    moveRing();
    if(spin||flight)schedule();
  }
  function setSpin(value){
    spin=value;$('turn').setAttribute('aria-pressed',spin);
    $('turn').title=spin?'Pause rotation':'Rotate automatically';
    $('turn').textContent=spin?'Ⅱ':'↻';schedule();
  }
  function aim(to){
    setSpin(false);hideTip();
    if(reduced.matches){Object.assign(camera,to);flight=null}
    else flight={start:performance.now(),from:{...camera},to,ms:650};
    schedule();
  }
  const center=(d,zoom)=>aim({x:d.x,y:d.y,z:d.z,zoom});
  const zoomTo=z=>center(dots[selected],clamp(z,1,25));
  function highlight(label){
    focus=label;
    [...$('mapLabels').children].forEach((b,i)=>b.setAttribute('aria-pressed',focus===i));
    schedule();
  }
  function reset(){highlight(-1);aim(home)}
  function play(i,next=null){
    const [fid,start,bird,,t]=points[i];
    playWindow(source.files[fid],[fid,start],names[bird],pretty(t),3,next,copyPath(i)&&copyPath(i)+'.mp3');
  }
  const percent=x=>(100*x).toFixed(1)+'%';
  function pick(i,move=false){
    selected=i;hideTip();
    $('zoomPlus').title='Zoom in on '+names[points[i][2]];
    const [fid,start,bird,confidence,t,,,,matches]=points[i];
    if(focus!==-1&&focus!==bird)highlight(-1);
    $('mapName').textContent=names[bird];$('mapName').style.color=palette[bird];
    $('mapStamp').textContent=pretty(t)+' · '+confidence.toFixed(2)+' score';
    const preview=$('mapPreview'),clip=example(i);
    preview.hidden=!copyPath(i);
    if(copyPath(i))preview.src=copyPath(i)+'.webp';
    const uncertain = ['3234:1815','1597:1908'].includes(key(i));
    $('mapHint').textContent=listeningHints[key(i)] || (uncertain?
      'Uncertain model suggestion. No clear peent stands out in this recording.':
      additions.has(key(i))?'Model suggestion · spectrogram checked':
      clip?.hint||(copyPath(i)?'Listening copy checked by ear.':'Model suggestion · unreviewed recording'));
    $('nearby').replaceChildren(...matches.map(([j,score])=>{
      const [,,label,,stamp]=points[j];
      const row=el('div'),listen=el('button','▶'),visit=el('button');
      listen.setAttribute('aria-label','Play '+names[label]+' '+pretty(stamp));listen.onclick=()=>play(j);
      visit.append(el('span',names[label]),el('small',pretty(stamp)),el('b',score.toFixed(4)+' ›'));
      visit.title='Select this call · cosine similarity '+score.toFixed(4);
      visit.onclick=()=>pick(j,true);row.append(listen,visit);return row;
    }));
    // Keep navigation available while the timeline and library load.
    function visitTool(tool,action){
      if(archive)return action();
      selectTool(tool);
      document.addEventListener('archive-ready',()=>{
        if(currentTool===tool)action();
      },{once:true});
    }
    $('mapEcho').onclick=()=>visitTool('echoes',()=>openEcho(fid,start));
    $('mapLibrary').onclick=()=>visitTool('library',()=>{selectTool('library');choose(names[bird])});
    if(move)center(dots[i],Math.max(zoomLevel(),4.5));
    schedule();
  }
  function zoomLevel(){return flight?.to.zoom??camera.zoom}
  $('hearPoint').onclick=()=>play(selected);
  $('nextCall').onclick=()=>{
    const group=byLabel[points[selected][2]];
    pick(group[(group.indexOf(selected)+1)%group.length],true);
  };
  const mixed=dots.filter(d=>d.bird===1&&points[points[d.i][8][0][0]][2]!==1)
    .sort((a,b)=>points[b.i][8][0][1]-points[a.i][8][0][1]);
  $('cardinalFact').textContent='For '+mixed.length+' of the '+byLabel[1].length+' cardinal clips, the closest call on another date carried a different bird’s name. Two sounds can overlap in a single window. Which one is the model following?';
  const comparisons=[
    ['972:687','1071:330','Listen for a long whistle under short, sharp chips. The whistle makes a thin horizontal line. The chips leave upright strokes above it.'],
    ['4029:3426','3273:1485','Both recordings have notes that slide down in pitch. In the second, the notes come faster and faster until they run together.']
  ];
  const featured=new Set(comparisons.flatMap(pair=>pair.slice(0,2)));
  const copyPath=i=>additions.has(key(i))?'/projects/hamilton/assets/map-'+key(i).replace(':','-'):
    featured.has(key(i))?'/projects/hamilton/assets/pair-'+key(i).replace(':','-'):example(i)?echoPath(example(i)):null;
  const controls=document.querySelectorAll('.pairOptions [aria-pressed]');
  function compare(index){
    const [a,b,caption]=comparisons[index];
    const ids=[a,b].map(k=>points.findIndex((_,i)=>key(i)===k));
    if(ids.some(i=>i<0)){
      document.querySelector('.pairStudy').hidden=true;
      return;
    }
    const match=points[ids[0]][8].find(([j])=>j===ids[1]);
    controls.forEach((btn,j)=>btn.setAttribute('aria-pressed',j===index));
    $('pairText').textContent=caption;
    $('pairAudio').replaceChildren(...ids.map(i=>{
      const btn=el('button'),img=el('img');
      img.src=copyPath(i)+'.webp';img.alt='Spectrogram of the three-second call';
      btn.append(el('strong','▶ '+names[points[i][2]]),img,el('small',pretty(points[i][4])));
      btn.onclick=()=>play(i);return btn;
    }));
    $('bothCalls').textContent='▶ Play both'+(match?' · '+match[1].toFixed(4)+' cosine':'');
    $('bothCalls').onclick=()=>play(ids[0],()=>play(ids[1]));
    $('outlier').onclick=()=>{
      highlight(-1);pick(ids[0]);
      const l=dots[ids[0]],r=dots[ids[1]];
      const mid={x:(l.x+r.x)/2,y:(l.y+r.y)/2,z:(l.z+r.z)/2};
      const distance=Math.hypot(l.x-r.x,l.y-r.y,l.z-r.z);
      center(mid,clamp(Math.min(width,height)*.57/(scale*distance),1,12));
      $('soundSpace').scrollIntoView({block:'start',behavior:reduced.matches?'instant':'smooth'});
    };
  }
  controls.forEach((b,i)=>b.onclick=()=>compare(i));compare(0);
  const date=t=>new Date(t*1000).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
  const stamps=points.map(p=>p[4]);
  $('projectionScope').textContent=fmt(points.length)+' clips from '+coverage+' dates, '+date(Math.min(...stamps))+' – '+date(Math.max(...stamps))+'. This is a fixed sample of '+names.length+' labels. We sampled across months and dates, with up to '+cap+' top-ranked matches per label at scores of 0.80 or higher with a local range score of at least 0.03, at most one per label per file minute. The sample also retains selected listening examples. Group size does not measure abundance.';
  $('mapCheck').textContent='On another date, the closest clip shared the starting label '+percent(agree/points.length)+' of the time in the original vectors and '+percent(mapAgree/points.length)+' on this map. BirdNET produced both the labels and the vectors. Agreement measures how these clips group together, not identification accuracy.';
  $('mapHelp').textContent=fmt(dots.length)+' clips · '+(matchMedia('(pointer: coarse)').matches
    ? 'Drag to rotate · Pinch to zoom' : 'Drag or scroll to rotate · Pinch to zoom');
  for(const [i,name] of names.entries()){
    const b=el('button',name);b.style.setProperty('--tone',palette[i]);
    b.onclick=()=>{
      if(focus===i){reset();return}
      highlight(i);
      const ids=byLabel[i];
      const seed=sampleCopies.map(k=>ids.find(j=>key(j)===k)).find(j=>j!==undefined)
        ??ids.find(j=>example(j)?.hint)??ids.find(j=>example(j))??ids[0];
      pick(seed);
      center(dots[seed],4.8);
    };
    $('mapLabels').append(b);
  }
  $('colorBy').onchange=()=>{
    paint=$('colorBy').value;
    const key=$('scaleKey');key.hidden=paint==='bird';
    const ticks=paint==='hour'?['00','05','09','15','19']:monthNames;
    const present=new Set(dots.map(d=>d.month));
    key.replaceChildren(...ticks.map((name,i)=>{
      if(paint==='month'&&!present.has(i))return null;
      const bar=el('span',name);bar.style.borderColor=(paint==='hour'?hours:months)[i];return bar;
    }).filter(Boolean));
    if(paint!=='bird'){highlight(-1);$('mapLabels').hidden=true}
    else $('mapLabels').hidden=false;
    schedule();
  };
  $('turn').onclick=()=>setSpin(!spin);
  $('zoomPlus').onclick=()=>zoomTo(zoomLevel()*1.7);
  $('zoomMinus').onclick=()=>zoomLevel()<1.8?reset():zoomTo(zoomLevel()/1.7);
  $('homeView').onclick=reset;
  const pointers=new Map();
  let drag;
  const position=e=>{const b=canvas.getBoundingClientRect();return [e.clientX-b.left,e.clientY-b.top]};
  const midpoint=()=>{
    const [a,b]=pointers.values();
    return [(a[0]+b[0])*.5,(a[1]+b[1])*.5];
  };
  function pan(dx,dy,origin=drag.center){
    // Convert a screen-plane displacement back to the camera's world coordinates.
    const cy=Math.cos(camera.yaw),sy=Math.sin(camera.yaw);
    const cp=Math.cos(camera.pitch),sp=Math.sin(camera.pitch);
    camera.x=origin.x+dx*cy+dy*sp*sy;
    camera.y=origin.y+dy*cp;
    camera.z=origin.z+dx*sy-dy*sp*cy;
  }
  const span=()=>{const [a,b]=pointers.values();return Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1]))};
  // Build lazily: a spin or pinch can run for hundreds of frames without a hit test.
  function indexDots(){
    heads.fill(-1);
    for(const d of dots){
      if(d.sx>=-hitRadius&&d.sx<=width+hitRadius&&d.sy>=-hitRadius&&d.sy<=height+hitRadius){
        const cell=(1+Math.floor(d.sy/hitRadius))*columns+1+Math.floor(d.sx/hitRadius);
        next[d.i]=heads[cell];
        heads[cell]=d.i;
      }
    }
    gridDirty=false;
  }
  function nearest(x,y){
    if(!heads)return -1;
    if(gridDirty)indexDots();
    const col=1+Math.floor(x/hitRadius),row=1+Math.floor(y/hitRadius);
    let best=-1,min=hitRadius*hitRadius;
    for(let r=Math.max(0,row-1);r<=Math.min(row+1,rows-1);r++){
      for(let c=Math.max(0,col-1);c<=Math.min(col+1,columns-1);c++){
        for(let i=heads[r*columns+c];i>=0;i=next[i]){
          const d=dots[i];
          if(focus!==-1&&focus!==d.bird)continue;
          const dist=(d.sx-x)**2+(d.sy-y)**2;
          // Preserve the first point in the original order for exact ties.
          if(dist<min||(dist===min&&i<best)){min=dist;best=i}
        }
      }
    }
    return best;
  }
  function hideTip(){
    hover=-1;
    ring.hidden=true;
    $('mapTip').hidden=true;
    canvas.style.cursor='grab';
  }
  // Trackpads send wheel events rather than two touch pointers. Keep page
  // scrolling and browser zoom unchanged outside the map.
  let gesture=null;
  function takeControl(){
    flight=null;
    if(spin)setSpin(false);
    hideTip();schedule();
  }
  function pinch(zoom,[x,y]){
    const previous=camera.zoom;
    camera.zoom=clamp(zoom,1,25);
    const delta=(1/previous-1/camera.zoom)/scale;
    pan((x-width/2)*delta,(y-height/2)*delta,{...camera});
  }
  canvas.addEventListener('wheel',e=>{
    e.preventDefault();
    if(gesture||pointers.size||!scale)return;
    takeControl();
    const unit=e.deltaMode===1?16:e.deltaMode===2?height:1;
    if(e.ctrlKey){
      pinch(camera.zoom*Math.exp(-e.deltaY*unit*.01),position(e));
    }else{
      camera.yaw-=e.deltaX*unit*.005;
      camera.pitch+=e.deltaY*unit*.005;
    }
  },{passive:false});

  // Safari reports cumulative magnification and twist since gesturestart.
  canvas.addEventListener('gesturestart',e=>{
    if(pointers.size)return;
    e.preventDefault();
    takeControl();
    const xy=position(e);
    gesture={zoom:camera.zoom,yaw:camera.yaw,
      pivot:xy.every(Number.isFinite)?xy:[width/2,height/2]};
  },{passive:false});
  canvas.addEventListener('gesturechange',e=>{
    if(!gesture)return;
    e.preventDefault();
    camera.yaw=gesture.yaw+(e.rotation||0)*Math.PI/180;
    pinch(gesture.zoom*(e.scale||1),gesture.pivot);
    schedule();
  },{passive:false});
  canvas.addEventListener('gestureend',e=>{
    if(gesture)e.preventDefault();
    gesture=null;
  },{passive:false});
  window.addEventListener('blur',()=>{gesture=null});
  canvas.onpointerdown=e=>{
    gesture=null;
    const [x,y]=position(e);setSpin(false);flight=null;
    canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,[x,y]);
    drag={x,y,center:{...camera},pan:e.shiftKey,mid:pointers.size===2?midpoint():null,yaw:camera.yaw,pitch:camera.pitch,zoom:camera.zoom,span:pointers.size===2?span():0,moved:pointers.size>1};
    hideTip();
  };
  canvas.onpointermove=e=>{
    const [x,y]=position(e);
    if(pointers.has(e.pointerId)){
      pointers.set(e.pointerId,[x,y]);
      if(!drag)return;
      if(pointers.size===2&&drag.span){
        camera.zoom=clamp(drag.zoom*span()/drag.span,1,25);
        const [u,v]=midpoint();
        pan(((drag.mid[0]-width/2)/drag.zoom-(u-width/2)/camera.zoom)/scale,
            ((drag.mid[1]-height/2)/drag.zoom-(v-height/2)/camera.zoom)/scale);
      }
      else if(pointers.size===1&&Math.hypot(x-drag.x,y-drag.y)>3){
        drag.moved=true;
        if(drag.pan){
          pan((drag.x-x)/(camera.zoom*scale),(drag.y-y)/(camera.zoom*scale));
          schedule();return;
        }
        camera.yaw=drag.yaw+(x-drag.x)*.008;
        camera.pitch=drag.pitch-(y-drag.y)*.008;
      }
      schedule();return;
    }
    if(e.pointerType!=='mouse'||spin)return;
    const id=nearest(x,y),tip=$('mapTip');
    if(id!==hover){
      hover=id;
      moveRing();
      tip.hidden=hover<0;
      canvas.style.cursor=hover<0?'grab':'pointer';
      if(hover>=0)tip.textContent=names[points[hover][2]]+' · '+pretty(points[hover][4]);
    }
    if(hover>=0){
      tip.style.left=clamp(x,115,width-115)+'px';tip.style.top=Math.max(y-42,10)+'px';
    }
  };
  canvas.onpointerleave=hideTip;
  canvas.onpointerup=canvas.onpointercancel=e=>{
    if(e.type==='pointerup'&&drag&&!drag.moved){
      const i=nearest(...position(e));
      if(i>=0){pick(i);setSpin(false)}
    }
    pointers.delete(e.pointerId);drag=null;schedule();
  };
  canvas.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-','Home','Enter'].includes(e.key))return;
    e.preventDefault();setSpin(false);flight=null;
    if(e.key==='Home')reset();
    else if(e.key==='Enter')play(selected);
    else if('+-='.includes(e.key))zoomTo(camera.zoom*(e.key==='-'?.67:1.5));
    else if(e.key==='ArrowUp'||e.key==='ArrowDown')camera.pitch+=e.key==='ArrowUp'?.16:-.16;
    else camera.yaw+=e.key==='ArrowRight'?.16:-.16;
    schedule();
  };
  new ResizeObserver(()=>{
    width=canvas.clientWidth;height=canvas.clientHeight;
    if(!width||!height)return;
    columns=Math.floor(width/hitRadius)+3;
    rows=Math.floor(height/hitRadius)+3;
    heads=new Int32Array(rows*columns).fill(-1);
    const ratio=Math.min(2,devicePixelRatio||1);
    canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
    ctx.setTransform(ratio,0,0,ratio,0,0);
    scale=Math.min((width-54)/(highX-lowX),(height-138)/(highY-lowY))*.96;
    if(initial&&!reduced.matches){camera.yaw=-.28;camera.zoom=.85;aim(home)}
    initial=false;schedule();
  }).observe(canvas);
  new IntersectionObserver(([entry])=>{inView=entry.isIntersecting;schedule()}).observe(canvas);
  reduced.addEventListener('change',()=>{if(reduced.matches)setSpin(false)});
  highlight(-1);pick(selected);
}
