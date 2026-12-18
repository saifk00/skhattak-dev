// A date in the public catalogue and a completed hour are different units.
(()=>{
  if(typeof window==='undefined')return;
  const mast=document.querySelector('.hero,#hero,.banner');
  const isExplorer=document.body.dataset.page==='explorer';
  const atlas=document.createElement('section');
  atlas.id='atlas';
  atlas.setAttribute('aria-label','Wet Meadow recordings');
  atlas.innerHTML=`<div class="wrap">
    <div class="overview">
      <div class="measure"><div class="extent">Wet Meadow</div><div id="scale">Loading the recording index…</div></div>
      <div class="ledger">
        <div class="indexKey"><span class="catalog"></span><span class="subset"></span><button class="expand" aria-controls="loupe" aria-expanded="false">Explore dates</button></div>
        <button class="strip" aria-label="Browse months by number of archived and analyzed days" aria-controls="loupe"><canvas></canvas><i></i><span class="hoverDate"></span></button>
        <div class="years"></div>
      </div>
    </div>
    <div id="loupe" inert><div><div class="inside">
      <div class="picker">
        <div class="months"><button aria-label="Previous month">←</button><select aria-label="Recording month"></select><button aria-label="Next month">→</button></div>
        <div class="week"></div><div class="dates"></div>
      </div>
      <div class="excerpt">
        <div class="eyebrow" id="dayStatus"></div>
        <h3 id="picked"></h3>
        <div id="hours"></div>
        <div id="hourInfo"></div>
        <div class="actions"><a class="openHour">Explore hour →</a><a class="raw" target="_blank" rel="noopener">Source recording ↗</a></div>
      </div>
      <div class="context"><div class="eyebrow">Days per month</div><p>January through December 2026. Gold counts dates with analyzed audio, including partial days. Teal shows dates still to process.</p><p id="duration"></p> <p id="model"></p>
      <a href="https://archive.org/details/hamiltonbioacousticsfieldrecordings" target="_blank" rel="noopener">Hamilton Naturalists’ Club ↗</a></div>
    </div></div></div></div>`;
  const slot=isExplorer?document.getElementById('atlasSlot'):document.querySelector('.journalHeader .recordingIndex');
  if(slot)slot.append(atlas);else mast.after(atlas);
  const q=s=>atlas.querySelector(s);
  const strip=q('.strip'),canvas=q('canvas'),expand=q('.expand'),loupe=q('#loupe');
  const months=q('select'),calendar=q('.dates'),hourLink=q('.openHour');
  const day=86400000,iso=t=>new Date(t).toISOString().slice(0,10);
  const formats=new Map();
  function format(date,options){
    const key=JSON.stringify(options);
    if(!formats.has(key))formats.set(key,new Intl.DateTimeFormat('en-US',{...options,timeZone:'UTC'}));
    return formats.get(key).format(new Date(date));
  }
  const pad=n=>String(n).padStart(2,'0');
  let buckets=[];

  const button=(text,label,click)=>{
    const b=document.createElement('button');
    b.textContent=text;b.setAttribute('aria-label',label);b.title=label;b.onclick=click;
    return b;
  };
  let scope,items,first,last,list,selected,hour,preferred='2026-12-03',preferredHour=1;
  for(const name of 'SMTWTFS')q('.week').append(Object.assign(document.createElement('span'),{textContent:name}));
  const desc=d=>scope.recorded[d]?'Analyzed':items.has(d)?'Archived only':'No archive entry';
  function mark(i){
    if(!buckets.length)return;
    const k=buckets.findIndex(b=>i>=b.first&&i<=b.last);
    const pin=q('.strip i');
    pin.style.left=100*(k+.5)/buckets.length+'%';
    pin.style.top='100%';
  }
  function draw(){
    if(!scope)return;
    const ratio=Math.max(2,window.devicePixelRatio);
    canvas.width=Math.round(strip.clientWidth*ratio);canvas.height=Math.round(strip.clientHeight*ratio);
    const h=canvas.height,ctx=canvas.getContext('2d');
    const years=q('.years');years.replaceChildren();
    buckets=[];
    list.forEach((date,i)=>{
      const month=date.slice(0,7);
      if(month!==buckets.at(-1)?.month)buckets.push({month,first:i,count:0,done:0});
      const b=buckets.at(-1);b.last=i;
      if(items.has(date))b.count++;
      if(scope.recorded[date])b.done++;
    });
    const w=canvas.width/buckets.length;
    buckets.forEach(({month,count,done},i)=>{
      const x=i*w,margin=Math.max(1,Math.floor(.11*w));
      const bar=(num,col)=>{
        ctx.fillStyle=col;
        ctx.fillRect(x+margin,h*(1-num/31),w-2*margin,h*num/31);
      };
      bar(count,'#648a88');bar(done,'#ffcf8a');
      {
        const year=document.createElement('span');
        year.textContent=format(month+'-01',{month:'short'});
        year.style.left=100*(i+.5)/buckets.length+'%';years.append(year);
      }
    });

    mark(list.indexOf(selected));
  }
  function details(){
    const row=scope.recorded[selected];
    q('#picked').textContent=format(selected,{month:'long',day:'numeric',year:'numeric'});
    const total=row?.reduce((a,b)=>a+b,0);
    q('#dayStatus').textContent=row?(total/3600).toFixed(1)+' h analyzed':desc(selected);
    const raw=q('.raw');
    raw.hidden=!items.has(selected);
    raw.href='https://archive.org/details/HNCSW7'+selected.replaceAll('-','');
    const hours=q('#hours');hours.hidden=!row;hours.replaceChildren();
    hourLink.hidden=!row||location.protocol==='file:';
    if(!row){
      q('#hourInfo').textContent=items.has(selected)?'Listed in the archive. Audio analysis is pending.':'No entry for this date in the station index.';
      return;
    }
    if(!row[hour])hour=row.findIndex(n=>n>0);
    function pick(h){
      hour=h;
      [...hours.children].forEach((b,i)=>b.setAttribute('aria-pressed',i===h));
      q('#hourInfo').textContent=pad(h)+':00 – '+pad(h+1)+':00   ·   '+(row[h]/60).toFixed(1)+' min analyzed';
      hourLink.href='/projects/hamilton/explore/?hour='+selected+'T'+pad(h)+'#window';
    }
    row.forEach((n,i)=>{
      const b=button('',pad(i)+':00 · '+(n/60).toFixed(1)+' min',()=>pick(i));
      b.disabled=!n;b.style.setProperty('--amount',Math.min(100,n/36)+'%');hours.append(b);
    });
    pick(hour);
  }
  function select(date,focus=false){
    const change=selected?.slice(0,7)!==date.slice(0,7);
    selected=date;months.value=date.slice(0,7);
    months.previousElementSibling.disabled=months.selectedIndex===0;
    months.nextElementSibling.disabled=months.selectedIndex===months.length-1;
    const begin=Date.parse(months.value+'-01');
    calendar.replaceChildren();
    for(let t=begin;iso(t).startsWith(months.value);t+=day){
      const d=iso(t),b=button(+d.slice(-2),d+' · '+desc(d),()=>select(d,true));
      if(t>last)break;
      if(t===begin)b.style.gridColumnStart=new Date(t).getUTCDay()+1;
      b.disabled=t<first||t>last;
      b.className=scope.recorded[d]?'analyzed':items.has(d)?'listed':'absent';
      b.setAttribute('aria-pressed',date===d);calendar.append(b);
      if(focus&&date===d)b.focus({preventScroll:true});
    }
    mark(list.indexOf(date));details();
    if(loupe.classList.contains('open')){
      if(change)window.archiveMotion?.refresh('.dates');
      window.archiveMotion?.refresh('.excerpt');
    }
  }
  function open(state){
    loupe.inert=!state;
    loupe.classList.toggle('open',state);
    expand.setAttribute('aria-expanded',state);strip.setAttribute('aria-expanded',state);
    expand.textContent=state?'Close dates':'Explore dates';
    if(state&&atlas.getBoundingClientRect().bottom+330>innerHeight){
      atlas.scrollIntoView({block:'start',behavior:document.documentElement.classList.contains('still')?'instant':'smooth'});
    }
  }
  expand.onclick=()=>open(loupe.inert);
  atlas.onkeydown=e=>{
    if(e.key==='Escape'&&!loupe.inert){open(false);expand.focus()}
  };
  function position(e,box=strip.getBoundingClientRect()){
    const k=Math.floor((e.clientX-box.left)/box.width*buckets.length);
    return buckets[Math.max(0,Math.min(k,buckets.length-1))];
  }
  let hoverBox;
  strip.onpointerenter=()=>{hoverBox=strip.getBoundingClientRect()};
  new ResizeObserver(()=>{hoverBox=null}).observe(strip);
  window.addEventListener('resize',()=>{hoverBox=null});
  strip.onpointermove=e=>{
    if(e.pointerType!=='mouse'||!scope)return;
    const box=hoverBox??=strip.getBoundingClientRect();
    const bucket=position(e,box);mark(bucket.first);
    const hint=q('.hoverDate');
    bucket.caption??=format(list[bucket.first],{month:'short',year:'numeric'})+' · '+bucket.count+' days · '+bucket.done+' analyzed';
    if(hint.textContent!==bucket.caption)hint.textContent=bucket.caption;
    hint.style.left=Math.max(94,Math.min(e.clientX-box.left,box.width-94))+'px';
    hint.style.display='block';
  };
  strip.onpointerleave=()=>{
    hoverBox=null;
    if(!scope)return;
    mark(list.indexOf(selected));
    q('.hoverDate').style.display='none';
  };
  strip.onclick=e=>{
    q('.hoverDate').style.display='none';
    if(e.detail)select(list[position(e).first]);
    if(loupe.inert)open(true);
  };
  months.onchange=()=>select(list.find(d=>d.startsWith(months.value)));
  for(const b of [months.previousElementSibling,months.nextElementSibling]){
    b.onclick=()=>{months.selectedIndex+=b===months.nextElementSibling?1:-1;months.onchange()};
  }
  if(isExplorer)hourLink.onclick=e=>{
    if(e.metaKey||e.ctrlKey||e.shiftKey)return;
    e.preventDefault();history.replaceState(null,'',hourLink.href);
    window.inspectHour(selected,hour);
  };
  new ResizeObserver(draw).observe(strip);
  window.station={
    locate(date,h){
      preferred=date;preferredHour=h;
      if(scope&&loupe.inert&&list.includes(date)){hour=h;select(date)}
    },
    update(data){
      if(!data)return;
      const initial=!scope;
      const keepFocus=atlas.contains(document.activeElement)?document.activeElement.getAttribute('aria-label'):null;
      scope=data;items=new Set(data.index);
      const done=Object.keys(data.recorded).sort();
      first=Date.parse(data.start);last=Date.parse(data.stop)-day;
      list=Array.from({length:1+(last-first)/day},(_,i)=>iso(first+i*day));
      months.replaceChildren(...[...new Set(list.map(d=>d.slice(0,7)))].map(m=>
        new Option(format(m+'-01',{month:'long',year:'numeric'}),m)));
      if(initial)hour=preferredHour;
      select(selected||(list.includes(preferred)?preferred:done.at(-1)));
      const h=data.seconds/3600;
      if(!document.body.classList.contains('journal'))q('.extent').innerHTML=h.toLocaleString('en-US',{maximumFractionDigits:1})+' <em>hours</em> of sound';
      q('#scale').textContent='Recordings on '+done.length+' of 365 days in 2026';
      const pending=items.size-done.length;
      q('.catalog').hidden=pending===0;
      q('.catalog').textContent=pending.toLocaleString()+' pending';
      q('.context p').textContent='Gold bars show days with recordings, including partial days.'+(pending?' Teal marks days awaiting analysis.':'');
      q('.subset').textContent='Days recorded per month';
      const minutes=Math.round(data.seconds/60);
      const duration=[Math.floor(minutes/1440),Math.floor(minutes/60)%24,minutes%60]
        .map((v,i)=>v?v+' '+['day','hour','minute'][i]+(v===1?'':'s'):'').filter(Boolean);
      q('#duration').textContent='Listening nonstop would take '+new Intl.ListFormat('en').format(duration)+'.';
      q('#model').textContent='BirdNET+ v3 listened for bird calls in '+data.windows.toLocaleString('en-US')+' three-second windows. Matches are unverified.';
      atlas.classList.add('loaded');draw();
      if(keepFocus)Array.from(atlas.querySelectorAll('[aria-label]')).find(b=>b.getAttribute('aria-label')===keepFocus)?.focus({preventScroll:true});
      if(initial)window.archiveMotion?.index();
    }
  };
})();
