// Seasonal visitors with repeated local matches. Source links are generated from guide slugs.
const travellers=[
 {name:'White-throated Sparrow',short:'White-throat',slug:'White-throated_Sparrow',
  life:'Many leave Canada’s northern forests for the eastern US. A few can spend winter here, so even a December call is worth checking.',
  cue:'A sharp chink, almost like two stones striking.'},
 {name:'Dark-eyed Junco',short:'Junco',slug:'Dark-eyed_Junco',
  life:'Juncos forage in flocks, hopping along the ground for fallen seeds. A flock that stays nearby can leave a trail of tiny calls across many days.',
  cue:'A high, clipped tick, sometimes several in a row.'},
 {name:'American Tree Sparrow',short:'Tree Sparrow',slug:'American_Tree_Sparrow',
  life:'This northern breeder comes south to feed in weedy fields through winter. Its name is misleading. Look for it low among the seed heads.',
  cue:'A light, musical teedle-eet traded between flockmates.'},
 {name:'American Pipit',short:'Pipit',slug:'American_Pipit',
  life:'A bird of tundra and mountain meadows, it can stop in open fields on its way south. A flyover may leave just a moment of sound.',
  cue:'Two rising syllables, pi-pit, often given in flight.'},
 {name:'Fox Sparrow',short:'Fox Sparrow',slug:'Fox_Sparrow',
  life:'This large sparrow scratches through fallen leaves for food. On the trip south from Canada, a patch of brush can make a good stop.',
  cue:'A firm, low smack from cover.'},
 {name:'Hermit Thrush',short:'Hermit Thrush',slug:'Hermit_Thrush',
  life:'This woodland bird heads south later than its close thrush relatives. Listen for a short call even when the forest has gone quiet.',
  cue:'A soft, low tchup, easy to miss under another bird.'}
];
// Each unordered pair has its own question, independent of the measured outcome.
const questions=[
 ['A White-throated Sparrow may be stopping for food on its way south. For a Dark-eyed Junco, this meadow could be home for the winter. Can you hear the changeover?',
  'Both sparrows feed near the ground. One can keep moving south while the other settles into weedy fields for winter. When do their calls overlap?',
  'One bird often calls from cover, the other from the air. How does a passing pipit compare with a sparrow that may linger in the brush?',
  'Two ground-feeding sparrows can use the same patch of leaves. Does the larger Fox Sparrow make as regular an appearance at the microphone?',
  'Both can pause in sheltered woods. The Hermit Thrush travels late for a thrush. Does its quiet call turn up alongside the sparrow’s sharp one?'],
 ['Both can spend winter in southern Ontario. Compare the junco’s tiny tick with the Tree Sparrow’s musical chatter. Do their busiest days coincide?',
  'An open field can be a winter home for a junco or a short stop for a travelling pipit. Which voice comes back more often?',
  'A junco may spend the winter here. A Fox Sparrow may pause just long enough to feed. Look for a run of days versus a short burst.',
  'A late-moving thrush can share the woodland floor with a wintering junco. How long do their calls overlap?'],
 ['Both use open ground. One may stay for the seeds, the other may call as it flies over. Compare how often they register across the season.',
  'Tree Sparrows search open fields for seeds. Fox Sparrows scratch through leaf litter. Could the meadow edge pick up both on the same day?',
  'The tree sparrow can be settling in for winter as the thrush travels south. Which sound lasts later into the season?'],
 ['The pipit often calls on the wing. The Fox Sparrow feeds under cover. Compare a sound from overhead with one from the undergrowth.',
  'Two travellers with different stopping places. The pipit favours open fields, the thrush the woods. Does the same week bring both within earshot?'],
 ['Both can hide under a canopy of shrubs. Compare two short, low calls and see why one microphone can struggle to tell them apart.']
];
let pair=[4,0],pickedDay;
const mins=n=>n+' '+(n===1?'minute':'minutes');
let migrationView;
async function updateMigration(){
  try{
    migrationView=recordingView(await forestArchive.view('migration'));
    migration();
  }catch(error){
    console.error(error);
    $('season').textContent='Could not load migration data. Refresh to try again.';
  }
}
function migration(changed=false){
  const {archive,days,effort,byName,day,hour,minute,stamp}=migrationView;
  const score=Number($('cutoff').value),period=$('periodFilter').value,span=+$('span').value;
  const inPeriod=h=>period==='all'||((h>=6&&h<19)===(period==='day'));
  const covered=days.map((d,i)=>effort[i].filter((v,h)=>inPeriod(h)).every(v=>v>=55));
  const valid=days.map((d,i)=>i).filter(i=>covered[i]);
  // Equal numbers of fully covered dates nearest the middle of each passage.
  function datesNear(month){
    const middle=Date.UTC(2026,month,1)/86400000;
    return valid.filter(i=>Math.abs(days[i]-middle)<=42)
      .sort((i,j)=>Math.abs(days[i]-middle)-Math.abs(days[j]-middle))
      .slice(0,span*7).sort((a,b)=>a-b);
  }
  const early=datesNear(4),late=datesNear(9);
  const birds=travellers.map((guide,index)=>{
    const a=byName.get(guide.name);
    const hits=(a?.taxon==='Aves'?a.rows:[]).filter(r=>r[2]>=Math.round(score*100000)&&r[4]>=300&&inPeriod(hour(r)));
    const counted=days.map(()=>0),best=new Map();
    for(const m of new Set(hits.map(minute)))counted[Math.floor(m/1440)-days[0]]++;
    for(const r of hits){
      const d=day(r);
      if(!best.has(d)||r[2]>best.get(d)[2])best.set(d,r);
    }
    const total=indices=>sum(indices.map(i=>counted[i]));
    const first=total(early),last=total(late);
    const peak=valid.reduce((best,i)=>best===null||counted[i]>counted[best]?i:best,null);
    return {...guide,index,counted,hits,best,first,last,peak,total:total(valid)};
  });
  const [a,b]=pair.map(i=>birds[i]);
  const [lo,hi]=[...pair].sort((a,b)=>a-b);
  $('season').textContent=dayText(days[0])+' – '+dayText(days.at(-1))+', 2026   ·   '+valid.length+' comparable days';
  const opposite=a.name==='Fox Sparrow'&&b.name==='White-throated Sparrow'&&a.first>a.last&&b.last>b.first;
  $('whyPair').textContent=opposite?
    'Listen for the Fox Sparrow’s low smack in spring and the White-throated Sparrow’s sharp chink in autumn.':questions[lo][hi-lo-1];
  // Scale only the visible bars. Keep selected dates and clip controls intact.
  function setScale(shared){
    $('perBird').setAttribute('aria-pressed',!shared);
    $('sharedScale').setAttribute('aria-pressed',shared);
    $('scaleNote').textContent=shared?'Both charts use the same scale.':'Each chart has its own scale.';
    const highest=Math.max(...plots.map(p=>p.maximum));
    for(const {maximum,scale,bars} of plots){
      const max=shared?highest:maximum;
      const step=max>100?10:2;
      const limit=Math.max(step,Math.ceil(max/step)*step);
      scale.replaceChildren(el('span',limit),el('span',limit/2),el('span',0));
      for(const [bar,minutes] of bars)bar.style.height=100*minutes/limit+'%';
    }
  }
  $('perBird').onclick=()=>setScale(false);
  $('sharedScale').onclick=()=>setScale(true);
  function sample(bird,i){
    return bird.best.get(days[i]);
  }
  function hear(bird,r){
    window.station?.locate(new Date(stamp(r)*1000).toISOString().slice(0,10),hour(r));
    playWindow(archive.files[r[0]],r,bird.name,pretty(stamp(r)),8);
  }
  function change(side,index){
    pair[side]=index;
    pickedDay=null;
    migration(true);
  }
  [a,b].forEach((bird,side)=>{
    const id=side?'B':'A',s=$('compare'+id),profile=$('profile'+id);
    s.replaceChildren(...birds.filter(t=>t.index!==pair[1-side]).map(t=>new Option(t.name,t.index)));
    s.value=bird.index;s.onchange=()=>change(side,Number(s.value));
    const hearBest=el('button',undefined,'clipBird'),source=el('a','Field guide ↗');
    const r=bird.total?sample(bird,bird.peak):null;
    hearBest.disabled=!r;
    hearBest.textContent=r?'▶  Hear '+dayText(days[bird.peak]):'No matches in this view';
    if(r)hearBest.onclick=()=>{show(bird.peak);hear(bird,r)};
    const slug=bird.slug;
    source.href='https://www.allaboutbirds.org/guide/'+slug+'/overview';source.target='_blank';source.rel='noopener';
    const actions=el('div',undefined,'birdActions'),cue=el('p',undefined,'cue');
    const voice=el('a','Listen for ');
    voice.href='https://www.allaboutbirds.org/guide/'+slug+'/sounds';voice.target='_blank';voice.rel='noopener';
    cue.append(voice,bird.cue[0].toLowerCase()+bird.cue.slice(1));
    actions.append(hearBest,source);
    const bio=el('div',undefined,'bio'),photo=el('img');
    photo.src='/projects/hamilton/assets/bird'+bird.index+'.jpg';
    photo.alt=bird.name+' · reference photograph';
    bio.append(photo,el('p',bird.life));
    profile.replaceChildren(bio,cue,actions);
  });
  const peakLine=t=>t.total?t.short+' matches peaked on '+dayText(days[t.peak])+' at '+mins(t.counted[t.peak]):'No '+t.short+' matches in this view';
  const overlap=valid.filter(i=>a.counted[i]&&b.counted[i]).length;
  $('duetText').textContent=valid.length?peakLine(a)+'. '+peakLine(b)+'. '+(a.total&&b.total?'Both registered on '+overlap+' of '+valid.length+' days.':''):'No days with sufficient recording time.';
  const plot=$('duet');
  plot.replaceChildren();
  const plots=[];
  const dayLabel=i=>dayText(days[i]);
  let last=-1;
  function show(i){
    if(last===i)return;
    pickedDay=days[i];
    $('prevDay').disabled=!i;$('nextDay').disabled=i===days.length-1;
    $('prevDay').onclick=()=>show(i-1);$('nextDay').onclick=()=>show(i+1);
    $('selectedDay').textContent=dayLabel(i)+(covered[i]?'':' · Incomplete coverage');
    plots.forEach(({row,bird,read})=>{
      read.textContent=covered[i]?mins(bird.counted[i]):'Excluded';
      if(last>=0){
        row.children[last].setAttribute('aria-pressed',false);
        row.children[last].tabIndex=-1;
      }
      row.children[i].setAttribute('aria-pressed',true);
      row.children[i].tabIndex=0;
    });
    last=i;
    $('daySounds').replaceChildren(...[a,b].map(bird=>{
      const btn=el('button'),r=covered[i]&&sample(bird,i);
      btn.append(el('span',bird.short),el('span',r?'▶ '+clock(stamp(r)):covered[i]?'No match':'Excluded'));
      btn.disabled=!r;
      if(r)btn.onclick=()=>hear(bird,r);
      return btn;
    }));
  }
  for(const bird of [a,b]){
    const lane=el('div',undefined,'lane'),title=el('div',undefined,'spread'),read=el('output');
    title.append(el('strong',bird.name),read);
    const row=el('div',undefined,'skyline');
    const bars=[],scale=el('div',undefined,'units');
    const maximum=bird.total?bird.counted[bird.peak]:0;
    plots.push({row,bird,read,maximum,scale,bars});
    // Drag across either lane to move both cursors. Arrows step by one date.
    function scrub(e){
      const box=row.getBoundingClientRect();
      show(Math.max(0,Math.min(days.length-1,Math.floor((e.clientX-box.left)/box.width*days.length))));
    }
    row.onpointerdown=e=>{row.setPointerCapture(e.pointerId);scrub(e)};
    row.onpointermove=e=>{if(row.hasPointerCapture(e.pointerId))scrub(e)};
    days.forEach((d,i)=>{
      const btn=el('button'),v=bird.counted[i];
      const label=dayLabel(i)+' · '+bird.name+' · '+(covered[i]?mins(v):'incomplete recording');
      btn.title=label;btn.setAttribute('aria-label',label);
      if(!covered[i])btn.className='gap';
      else if(v){
        const bar=el('i');
        bars.push([bar,v]);
        btn.append(bar);
      }else btn.className='silent';
      btn.setAttribute('aria-pressed',false);btn.tabIndex=-1;
      btn.onclick=()=>show(i);
      btn.onkeydown=e=>{
        const j=i+({ArrowLeft:-1,ArrowRight:1}[e.key]||0);
        if(j!==i&&row.children[j]){e.preventDefault();show(j);row.children[j].focus({preventScroll:true})}
      };
      row.append(btn);
    });
    lane.append(title,scale,row);plot.append(lane);
  }
  setScale($('sharedScale').getAttribute('aria-pressed')==='true');
  const ticks=el('div',undefined,'dateTicks');
  const steps=Math.min(days.length-1,innerWidth<640?3:6);
  for(let i=0;i<=steps;i++)ticks.append(el('span',dayLabel(Math.round(i*(days.length-1)/(steps||1)))));
  plot.append(ticks);
  const selected=days.indexOf(pickedDay);
  show(selected>=0?selected:(a.total?a.peak:b.total?b.peak:valid[0]??0));
  const range=g=>dayLabel(g[0])+' – '+dayLabel(g.at(-1));
  const shifts=$('shifts');
  shifts.replaceChildren();
  if(early.length===span*7&&late.length===span*7){
    const order=[...birds].sort((a,b)=>(a.last-a.first)-(b.last-b.first));
    const max=Math.max(1,...order.flatMap(t=>[t.first,t.last]));
    const head=el('div',undefined,'periodHead');
    head.append(el('span','Migrant'),el('span',range(early)),el('span',range(late)));
    shifts.append(head);
    const falling=order[0],rising=order.at(-1);
    const report=[falling.last<falling.first?falling.short+' fell from '+falling.first+' to '+mins(falling.last)+'.':'',
      rising.last>rising.first?rising.short+' rose from '+rising.first+' to '+mins(rising.last)+'.':''].filter(Boolean);
    $('flightLead').textContent='Matching minutes on '+(span*7)+' spring days and '+(span*7)+' autumn days. '+(report.join(' ')||'No change at this setting.');
    for(const t of order){
      const btn=el('button',undefined,'shiftRow');
      btn.append(el('span',t.name));
      for(const n of [t.first,t.last]){
        const track=el('span'),bar=el('i');
        bar.style.width=n/max*100+'%';track.append(bar,el('b',n));btn.append(track);
      }
      btn.setAttribute('aria-label',t.name+', '+t.first+' minutes early, '+t.last+' late. Compare above.');
      btn.onclick=()=>{
        if(!pair.includes(t.index))change(0,t.index);
        $('compare'+(pair[0]===t.index?'A':'B')).focus({preventScroll:true});
        $('flight').scrollIntoView({behavior:document.documentElement.classList.contains('still')?'instant':'smooth'});
      };
      shifts.append(btn);
    }
    shifts.append(el('p','Select a bird to compare it above.','caption'));
  }else $('flightLead').textContent='Too few dates. Try a shorter comparison.';
  $('method').textContent='For spring and autumn, we take equal numbers of eligible dates closest to May 1 and October 1, within six weeks of each. One minute counts once per bird, however many calls occur. Each included hour needs at least 55 recorded minutes. We use a BirdNET score of at least '+score.toFixed(2)+' and a local weekly range score of at least 0.03. '+(period==='all'?'All hours count.':period==='day'?'Hours from 06:00 to 18:59 count.':'Hours from 19:00 to 05:59 count.')+' A change in calls alone cannot show that a bird arrived or left.';
  for(const id of ['span','cutoff','periodFilter'])$(id).onchange=()=>{pickedDay=null;migration(true)};
  window.archiveMotion?.charts(changed?'compare':undefined);
  if(changed)window.archiveMotion?.refresh('#whyPair');
}
