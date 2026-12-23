const canceled=journal.rows.filter(r=>r.Status=='Canceled'),planned=journal.rows.filter(r=>r.Status=='Scheduled')
const rows=journal.rows.filter(r=>!['Canceled','Scheduled'].includes(r.Status)),unique=a=>[...new Set(a)],fmt=n=>Math.round(n).toLocaleString('en-US'),esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;'),icon=n=>'<i data-lucide="'+n+'"></i>',icons=()=>lucide.createIcons(),footer=document.querySelector('footer'),sheet=$('sheet'),photo=$('photo'),card=$('card'),seek=$('seek'),last=rows.length-1
const date=r=>new Date(r.Date+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'}),duration=(a,b)=>1+Math.round((Date.parse(b.EndDate||b.Date)-Date.parse(a.Date))/86400000),flag=r=>[...r.Code.toUpperCase()].map(c=>String.fromCodePoint(127397+c.charCodeAt(0))).join(''),modes={car:'car',plane:'plane',train:'train-front',bus:'bus',start:'map-pin'},tripNames=unique(rows.map(r=>r.Trip))
function pathFor(prev,r){
 if(!r.Waypoints)return d3.geoInterpolate(prev.pos,r.pos)
 const points=[prev.pos,...JSON.parse(r.Waypoints).map(([y,x])=>[x,y]),r.pos]
 const legs=points.slice(1).map((p,i)=>d3.geoInterpolate(points[i],p))
 const distance=d3.sum(legs,f=>f.distance)
 function point(t){
 let d=Math.min(1,Math.max(0,t))*distance
 for(const f of legs){if(d<=f.distance)return f(d/(f.distance||1));d-=f.distance}
 return r.pos
 }
 point.distance=distance;return point
}
let total=0
rows.forEach((r,i)=>{
 r.i=i;r.pos=[+r.Longitude,+r.Latitude];let prev=rows[Math.max(0,i-1)]
 r.path=pathFor(prev,r);r.mi=+r.Miles||r.path.distance*3958.76;r.sum=total+=r.mi;r.pics=r.Photos=='No'?[]:journal.photos[r.Folder]||[];r.cover=journal.covers?.[r.Folder]?.src||r.pics[0];r.people=(r.People=='Solo'?'':r.People).split(';').map(x=>x.trim()).filter(Boolean)
})
const names=unique(rows.flatMap(r=>r.people)),allTrips=tripNames.filter(n=>rows.some(r=>r.Trip==n&&r.Type=='visit')),counts=(list=rows)=>{let visits=list.filter(r=>['visit','home'].includes(r.Type));return [list.reduce((s,r)=>s+r.mi,0),unique(visits.map(r=>r.Code)).length,unique(visits.map(r=>r.City)).length,list.filter(r=>r.Mode=='plane').length,unique(visits.filter(r=>r.Type=='visit').map(r=>r.Trip)).length,list.length?duration(list[0],list.at(-1)):0]}
let mode='intro',idx=0,progress=1,playing=false,clock=0,leg=0,rate=1,filter=null,manualCam=false,previous=performance.now(),recap=false
function counters(id,list,partial=0){
 let c=counts(list);c[0]+=partial
 $(id).innerHTML=c.map((n,i)=>'<div><b>'+fmt(n)+'</b><small>'+icon(['route','globe-2','map-pin','plane','briefcase','calendar-days'][i])+['Miles traveled','Countries','Cities','Flights','Trips','Days abroad'][i]+'</small></div>').join('')
}
function setMode(m){
 if(m!=='tour'||!playing)$('awards').replaceChildren()
 mode=m;document.body.className=m;footer.hidden=card.hidden=m!='tour';$('tools').hidden=m=='intro';filter=null;manualCam=false;dirty=true;sheet.close();playing=false
}
function home(){hidePlayer();setMode('intro');cam=[6,43,.82]}
function explore(){setMode('explore');cam=[6,43,.89]}
function manual(){if(mode=='intro'){setMode('explore')}manualCam=true;if(playing)pause()}
function controls(){
 $('modeLabel').textContent=recap?(playing?'Recap':'Paused'):'Timeline'
 $('play').hidden=$('speed').hidden=!recap
 $('play').innerHTML=icon(playing?'pause':'play');$('play').ariaLabel=playing?'Pause':'Resume'
 $('prevStop').disabled=idx===0
 $('nextStop').innerHTML=recap?icon('skip-forward'):(idx==last?'Finale':'Next')+icon('chevron-right')
 $('nextStop').classList.toggle('forward',!recap)
 icons()
}
function pause(){frozen=true;playing=false;if(mode=='tour'&&progress==1)showCard();controls()}
function togglePlay(){if(!recap)return;if(playing)pause();else{frozen=false;playing=true;manualCam=false;if(progress==1)showCard();controls()}}
function speed(){rate=({1:1.5,1.5:2,2:4,4:.5,.5:1})[rate];$('speed').textContent=rate+'×'}
function start(){
 previous=performance.now()
 go(1,true,true)
}
function hold(i){
 const r=rows[i]
 if(!i)return 0
 if(i===last)return r.EndDate?3600:1650
 if(rows[i+1]?.Type==='loop')return 0
 if(r.Type==='loop')return 320
 if(r.Type==='home')return i===1?2300:480
 if(r.Type==='finish')return 1900
 if(!['visit','excursion'].includes(r.Type)||r.Photos==='No')return 0
 return r.pics.length?3400:2200
}
function travelTime(i){
 const r=rows[i]
 if(!i)return 0
 if(i===1&&r.From==='LAX'&&r.To==='LHR')return 1550
 if(r.Type==='loop')return 4600
 if(r.Mode==='plane')return Math.min(1900,980+Math.sqrt(r.mi)*12)
 if(r.Mode==='train')return Math.min(1400,770+r.mi*1.4)
 return Math.min(1100,600+r.mi*1.65)
}
// Keep each transport leg for the map, with a smaller set of stops for manual navigation.
const stops=rows.filter((r,i)=>i<=1||i===last||r.Type==='loop'||(['visit','excursion'].includes(r.Type)&&r.Photos!=='No'&&rows[i+1]?.Type!=='loop')).map(r=>r.i)
const stopIndex=i=>stops.findIndex(n=>n>=i)
function destination(i){
 if(!recap)return stops[stopIndex(i)]
 while(i<last&&!hold(i))i++
 return i
}
function zoomAt(i){
 if(!i)return recap?.55:1.6
 const r=rows[i],next=rows[i+1]
 if(r.Type==='loop')return 3.2
 if(r.Type==='home')return 2.05
 if(r.Type==='layover')return 1.35
 if(!hold(i)&&next&&(next.Mode!=='plane'||r.Mode!=='plane'))return 3.8
 if(r.Mode==='plane')return 2.25
 return 4.6
}
function smooth(t){return t*t*(3-2*t)}
function routeProgress(i,t){
 if(!recap&&stops.includes(i)&&stops.includes(i-1))return smooth(t)
 // Carry speed through connections. Ease to a stop only at destinations.
 const enter=i===1?1:(recap?hold(i-1):stops.includes(i-1))?0:rows[i].Mode==='plane'?.4:.85
 const leave=(recap?hold(i):stops.includes(i))?0:rows[i].Mode==='plane'?.4:.85
 return smooth(t)+t*(1-t)*((1-t)*enter-t*leave)
}
function liveDistance(){
 const r=rows[idx],miles=fmt(r.sum-r.mi*(1-progress))
 if(recap)$('liveMiles').textContent=miles+' mi'
 return miles
}
function stamp(){
 const r=rows[idx]
 const value=idx===last&&r.EndDate&&progress===1?date({Date:r.EndDate}):r.Type==='loop'?when(r):date(r)
 $('stamp').textContent=value
 liveDistance()
}
function award(r){
 if(!r.mi)return
 const pill=document.createElement('div')
 pill.className='distance'
 pill.style.setProperty('--accent',colors[r.Mode])
 pill.style.animationDuration=Math.max(.68,1.35/Math.max(rate,1))+'s'
 pill.innerHTML=icon(modes[r.Mode])+' +'+fmt(r.mi)+' mi'
 pill.setAttribute('aria-label',r.Mode+' · '+fmt(r.mi)+' miles')
 const stack=$('awards')
 if(stack.children.length>=2)stack.lastElementChild.remove()
 stack.prepend(pill);lucide.createIcons({root:pill})
 pill.onanimationend=()=>pill.remove()
}
function updateTrack(){
 stamp()
 const pos=recap?idx:stopIndex(idx)
 seek.max=recap?last:stops.length-1
 seek.value=pos
 $('ticks').children[1].textContent=(pos+1)+' of '+(+seek.max+1)
}
function connection(){
 const r=rows[idx]
 const route=r.Mode==='plane'?r.From+' – '+r.To:rows[idx-1].City+' – '+r.City
 const line=$('inMotion')
 if(line){
  line.innerHTML=icon(modes[r.Mode])+'<span>'+esc(route)+'</span>'
  lucide.createIcons({root:line})
 }
}
function motionCard(){
 let stop=rows[destination(idx)]
 if(stop.Type==='loop')stop=rows[stop.i-1]
 card.classList.toggle('london',stop.City==='London')
 card.innerHTML='<div class=kicker>'+esc(!recap||rows[idx].Trip===stop.City?'On the way':rows[idx].Trip)+'</div><h2>'+flag(stop)+' '+esc(stop.City)+'</h2><div id=inMotion></div>'
 connection()
 if(stop.pics.length&&(stop.Type!=='home'||stop.i===1)){const preload=new Image();preload.src=stop.cover}
}
function transfer(){
 award(rows[idx])
 clock-=leg
 idx++
 leg=travelTime(idx)
 progress=0
 updateTrack()
 const c=counts(rows.slice(0,idx))
 $('running').querySelectorAll('b').forEach((b,i)=>b.textContent=fmt(c[i]))
 if(rows[idx].Type==='loop')showCard();else connection()
}

function navigate(i,animate=false){go(i,recap&&playing,animate,recap)}
function step(d){
 if(!recap){
  const pos=stopIndex(idx)
  if(d<0)return go(stops[Math.max(0,pos-1)])
  if(progress<1)return go(stops[pos])
  if(idx===last)return finish()
  return go(idx+1,false,true)
 }
 if(!idx&&d<0)return;if(idx+d>last)return finish();navigate(Math.max(0,idx+d),d>0)}
function go(i,auto=false,animate=false,inRecap=auto){
 if(i===0&&auto){i=1;animate=true}
 setMode('tour');idx=i;playing=auto;frozen=false;let r=rows[i]
 recap=inRecap
 $('journeyPanel').classList.toggle('automatic',recap)
 leg=animate?travelTime(i):0
 clock=0;progress=leg?0:1;updateTrack()
 counters('running',rows.slice(0,i+(leg?0:1)))
 showCard();controls();camera()
}
function camera(){
 const r=rows[idx],p=r.path(progress)
 const z0=zoomAt(Math.max(0,idx-1)),z1=zoomAt(idx)
 const t=smooth(progress)
 let z=Math.exp((1-t)*Math.log(z0)+t*Math.log(z1))
 if(r.Type==='loop'){
  const q=smooth(Math.min(1,progress*4,(1-progress)*4))
  cam=[p[0]*(1-q)-16.985*q,p[1]*(1-q)+32.755*q,Math.exp(Math.log(z)*(1-q)+Math.log(73)*q)]
 }else{
  if(r.Mode==='plane'){
   const wide=Math.min(1.5,27/Math.max(.1,r.path.distance/rad))
   const spread=Math.sin(Math.PI*progress)**2
   z=Math.exp((1-spread)*Math.log(z)+spread*Math.log(wide))
  }
  cam=[...p,z]
 }
 dirty=true
}
function visitEnd(r){
 if(r.Type!='visit')return null
 const next=rows[r.i+1]
 if(next?.Type=='loop')return rows[r.i+2]
 return next
}
function when(r){
 const d=r.Arrival?.slice(0,10)
 if(r.EndDate)return date(r)+' – '+date({Date:r.EndDate})
 if(d&&d!=r.Date)return date(r)+' – '+date({Date:d})
 return date(r)
}
function showCard(){
 const loop=rows[idx].Type==='loop',display=loop?idx-1:idx
 if(progress<1&&!loop){motionCard();return}
 if(playing&&rows[idx].Type==='home'&&idx>1&&idx!==last){motionCard();return}
 card.classList.toggle('london',rows[idx].City=='London')
 let r=rows[display],next=visitEnd(r),flying=progress<1&&!loop,days=next&&r.Type=='visit'?duration(r,next):1
 let info=r.Type=='layover'?'Layover':r.Type=='home'?'Home base':r.people.length?esc(r.people.join(', ')):r.Type==='excursion'?'Day out':r.People=='Solo'?'Solo':r.Type=='visit'?esc(r.Country):esc(r.Trip)
 card.innerHTML=(!flying&&r.pics.length?'<img id=slide style="height:auto;aspect-ratio:16/9" alt="'+esc(r.City)+'" src="'+esc(r.cover)+'" onclick="detail(idx)">':'')+'<div class=kicker style="margin-top:10px">'+esc(r.Type==='excursion'?'From London':r===rows[last]&&r.EndDate?'Final days in London':r.Trip)+'</div><h2>'+flag(r)+' '+esc(r.City)+'</h2><p>'+when(r)+(days>1?' – '+date(next):'')+' · '+info+'</p><div class=row><small>'+icon(modes[r.Mode])+' '+esc(r.From&&r.To?r.From+' – '+r.To:r.Mode=='start'?'Departure':r.Mode.toUpperCase())+'</small><button class=primary onclick="detail(idx)">'+(r.pics.length?'View photos':'Details')+'</button></div>'
 icons()
}
function frame(now){
 const dt=Math.min(250,Math.max(0,now-previous));previous=now
 let moving=drag
 if(mode==='tour'&&!sheet.open&&(playing||(!recap&&progress<1))){
  clock+=dt*(recap?rate:1)
  if(!recap)while(idx<last&&clock>=leg&&!stops.includes(idx))transfer()
  if(playing){
   while(idx<last&&clock>=leg&&!hold(idx)){
    if(progress===1||!leg){go(idx+1,true,true);break}
    transfer()
   }
  }
  if(progress<1){
   const t=Math.min(1,clock/leg)
   progress=t===1?1:routeProgress(idx,t)
   if(!manualCam)camera()
   dirty=true;moving=true
   const r=rows[idx]
   $('running').querySelector('b').textContent=liveDistance()
   if(t===1){
    award(r);stamp()
    counters('running',rows.slice(0,idx+1))
    if(r.Type!=='loop')showCard();if(!recap)controls()
   }
  }
  if(progress===1&&playing&&clock-leg>=Math.min(hold(idx),7000*rate)){
   if(idx===last)finish()
   else go(idx+1,true,true)
  }
 }
 if(dirty||!still&&!moving)draw(moving)
 requestAnimationFrame(frame)
}
let frozen=false
function openSheet(title,html,view=''){pause();sheet.className=view;sheet.innerHTML='<div class=row><h2>'+title+'</h2><button aria-label="Close" onclick="sheet.close()">'+icon('x')+'</button></div>'+html;sheet.showModal();sheet.scrollTop=0;icons()}
let galleryRow
function detail(i){
 const original=i
 if(rows[i].Type==="loop")i--
 galleryRow=rows[i]
 let r=rows[i],n=visitEnd(rows[i]),pics=r.pics
 if(mode!='tour'||original!=idx||progress<1&&rows[idx].Type!=='loop'){
  const stop=stops.includes(i)?i:stops.find(j=>rows[j].City===r.City)||stops[stopIndex(i)]
  go(stop)
 }
 let text=r.Type=='layover'?'Layover':r.Type=='home'?'Home base':r.people.length?esc(r.people.join(', ')):r.Type==='excursion'?'Day out':r.People=='Solo'?'Solo':r.Type=='visit'?esc(r.Country):esc(r.Trip)
 openSheet(flag(r)+' '+esc(r.City),'<p>'+esc(r.Country)+' · '+when(r)+(n&&r.Type=='visit'&&r.Date!=n.Date?' – '+date(n):'')+'<br>'+text+'</p>'+(r.Mode=='plane'?'<p>'+[r.From+' – '+r.To,r.Airline+' '+r.Flight,r.Aircraft,r.Departure?.slice(11)+' → '+r.Arrival?.slice(11)+' local',r.SeatType,r.ExtraLegroom=='Yes'?'Extra legroom':'',arrivalNote(r)].filter(x=>x?.trim()).map(esc).join(' · ')+'</p>':'')+'<div class=gallery>'+pics.map((src,j)=>'<img tabindex="0" alt="'+esc(r.City)+' photo '+(j+1)+'" src="'+esc(src)+'" onclick="light('+j+')" onkeydown="if(event.key===\'Enter\')light('+j+')">').join('')+'</div>'+(pics.length?'':r.Photos=='No'?'':'<small>Photos to come</small>'))
}
let picIndex=0
function light(j){let pics=galleryRow.pics;picIndex=(j+pics.length)%pics.length;photo.innerHTML='<img src="'+esc(pics[picIndex])+'" alt="'+esc(galleryRow.City)+'"><button onclick="light(picIndex-1)" aria-label="Previous photo">'+icon('chevron-left')+'</button>'+(picIndex+1)+' / '+pics.length+'<button onclick="light(picIndex+1)" aria-label="Next photo">'+icon('chevron-right')+'</button><button onclick="photo.close()" aria-label="Close photo">'+icon('x')+'</button>';photo.showModal();icons()}
function shared(n){return rows.filter(r=>r.people.includes(n))}
function tripCount(n){return unique(shared(n).map(r=>r.Trip)).length}
names.sort((a,b)=>tripCount(b)-tripCount(a)||a.localeCompare(b))
function arrivalNote(r){
 const n=+r.ArrivalDelayMin
 return !Number.isFinite(n)||r.ArrivalDelayMin===''?'':n===0?'On schedule':Math.abs(n)+' min '+(n>0?'late':'early')
}
function elapsed(n){return Math.floor(n/60)+'h '+n%60+'m'}
function flightPanel(flights){
 const f=flights.filter(r=>r.ArrivalDelayMin!==''&&r.ArrivalDelayMin!=null)
 if(!f.length)return ''
 const late=f.filter(r=>+r.ArrivalDelayMin>=15).sort((a,b)=>b.ArrivalDelayMin-a.ArrivalDelayMin)
 const early=f.filter(r=>+r.ArrivalDelayMin<0),seated=f.filter(r=>r.SeatType)
 const seats=['Window','Middle','Aisle'].map((type,i)=>({type,count:seated.filter(r=>r.SeatType==type).length,color:['#73c7ff','#ffca71','#7de6c0'][i]}))
 const legroom=f.filter(r=>r.ExtraLegroom=='Yes').sort((a,b)=>a.i-b.i)
 const gate=d3.sum(f,r=>+r.GateMinutes)
 const metrics=[[elapsed(gate),'Gate to gate'],[late.length,'15+ min late'],[elapsed(d3.sum(f,r=>Math.max(0,+r.ArrivalDelayMin))),'All late minutes'],[elapsed(-d3.sum(early,r=>+r.ArrivalDelayMin)),'Early minutes'],[early.length,'Early arrivals'],[canceled.length,'Canceled flights']]
 const flightLine=r=>'<button class=entry onclick="detail('+r.i+')"><div>'+esc(r.From+' – '+r.To)+'<small>'+date(r)+' · '+esc(r.Airline)+'</small></div><span>'+esc(arrivalNote(r))+'</span></button>'
 return '<div class=flightbox><div class=kicker>Flight record · '+f.length+' flown</div><div class=big><strong>'+Math.round(100*(1-late.length/f.length))+'% on time</strong></div><p>'+(f.length-late.length)+' of '+f.length+' arrived less than 15 minutes late.</p><div class=metrics>'+metrics.map(([n,t])=>'<div>'+n+'<small>'+t+'</small></div>').join('')+'</div></div>'+
 '<h3>Where you sat</h3><div class=seatbar>'+seats.map(s=>'<div style="background:'+s.color+';flex:'+s.count+'"></div>').join('')+'</div><div class=row>'+seats.map(s=>'<span style="color:'+s.color+'">'+s.count+' '+s.type.toLowerCase()+'</span>').join('')+'</div>'+
 '<details><summary>'+legroom.length+' extra-legroom flights · '+Math.round(100*legroom.length/seated.length)+'%</summary>'+legroom.map(flightLine).join('')+'</details>'+
 '<details><summary>Late arrivals · 15+ minutes</summary>'+late.map(flightLine).join('')+'</details>'+
 (late.length?'<h3>Longest arrival delay</h3>'+flightLine(late[0]):'')+
 canceled.map(r=>'<p>'+date(r)+' · '+esc(r.Flight+' '+r.From+' – '+r.To)+' canceled. Excluded from flight totals.</p>').join('')+
 planned.map(r=>'<p>Scheduled · '+date(r)+' · '+esc(r.From+' – '+r.To)+' · excluded from totals</p>').join('')
}
function companionRecord(){
 const visits=rows.filter(r=>r.Type==='visit')
 const ranking=names.map(name=>({name,trips:unique(visits.filter(r=>r.people.includes(name)).map(r=>r.Trip)).length}))
 const best=Math.max(0,...ranking.map(r=>r.trips))
 return {best,leaders:ranking.filter(r=>r.trips===best).map(r=>r.name)}
}
function stats(){
 const flights=rows.filter(r=>r.Mode==='plane').sort((a,b)=>b.mi-a.mi)
 const [miles,countries,cities,air,trips,days]=counts()
 const {best,leaders}=companionRecord()
 const headline='<div class="totalsPanel"><div class="totalsLabel">'+icon('route')+' Travel totals</div><div class="mileHero">'+fmt(miles)+' <span>miles</span></div>'+
 '<div class="keyTotals">'+[[trips,'Trips','#7ee6c6'],[countries,'Countries','#ffda88'],[cities,'Cities','#ccaaff'],[days,'Days abroad','#90d6ff']].map(([n,t,c])=>'<div><b style="color:'+c+'">'+n+'</b><small>'+t+'</small></div>').join('')+'</div></div>'
 const transport='<div class="modeBreakdown">'+['plane','train','bus','car'].map(m=>'<div style="--ink:'+colors[m]+'">'+icon(modes[m])+'<span>'+m+'</span><b>'+fmt(d3.sum(rows.filter(r=>r.Mode===m),r=>r.mi))+' mi</b></div>').join('')+'</div>'
 const companion=best?'<div class="companion">'+icon('users')+'<div><small>Most frequent travel companion'+(leaders.length>1?'s':'')+'</small><b>'+esc(leaders.join(' & '))+'</b></div><span>'+best+' shared trip'+(best===1?'':'s')+'</span></div>':''
 const carriers=flights.map(r=>r.Airline).filter(Boolean)
 const airlineList=unique(carriers).sort((a,b)=>carriers.filter(x=>x===b).length-carriers.filter(x=>x===a).length)
 const ports=unique(flights.flatMap(r=>[r.From,r.To]).filter(Boolean)).length
 const airInfo='<h3>Flight stats</h3><div class="airSummary">'+[[air,'Flights'],[ports,'Airports'],[airlineList.length,'Airlines'],[airlineList[0]||'—','Top airline']].map(([n,t])=>'<div><b>'+esc(n)+'</b><small>'+t+'</small></div>').join('')+'</div>'
 const extremes=flights.length?[[flights[0],'Longest'],[flights.at(-1),'Shortest']].map(([r,t])=>'<h3>'+t+' flight</h3><p>'+esc(r.From+' – '+r.To)+' · '+fmt(r.mi)+' mi</p>').join(''):''
 openSheet('Semester stats',headline+transport+companion+airInfo+flightPanel(flights)+extremes+'<p>Ground miles are estimates. Connections and US endpoints are excluded from city and country counts.</p><button onclick="finish()">Semester finale</button><a href="credits.txt" target="_blank">Credits</a>','statsView')
}
function finish(k=0){
 let c=counts(),{best,leaders}=companionRecord(),top=leaders.join(' & ')
 if(allTrips.some(n=>!rows.some(r=>r.Trip==n&&r.People)))top=null
 let frames=[[fmt(total)+' miles',(total/24901).toFixed(2)+' times around the Earth'],[c[1]+' countries',c[2]+' cities across '+c[4]+' trips'],...(top?[[esc(top),'Most frequent travel companion · '+best+' trips']]:[]),[c[5]+' days','One semester abroad · '+date(rows[0])+' – '+date({Date:rows[last].EndDate||rows[last].Date})]]
 explore();cam=[3,47,.86];openSheet('Abroad Wrapped 2026','<div class=big><strong>'+frames[k][0]+'</strong></div><p>'+frames[k][1]+'</p><section><button class=primary onclick="'+(k==frames.length-1?'start()':'finish('+(k+1)+')')+'">'+(k==frames.length-1?'Replay':'Next')+'</button><button onclick="explore()">Explore map</button></section>')
 clearTimeout(window.advance);if(k<frames.length-1)window.advance=setTimeout(()=>{if(sheet.open&&sheet.querySelector('.big'))finish(k+1)},3300/rate)
}
function hidePlayer(){
 $('player').hidden=true
 $('music').setAttribute('aria-expanded','false')
}
function sound(){
 const p=$('player')
 if(!p.hidden)return hidePlayer()
 if(!p.querySelector('iframe')){
  const frame=document.createElement('iframe')
  frame.title='VOGUE by Don Toliver';frame.height=152
  frame.allow='autoplay; encrypted-media'
  frame.src='https://open.spotify.com/embed/track/3QfpOyHrXIma6x7Im5n0MF?theme=0'
  p.append(frame)
 }
 p.hidden=false;$('music').setAttribute('aria-expanded','true')
}
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#player,#music'))hidePlayer()})
seek.max=last;seek.oninput=()=>navigate(recap?+seek.value:stops[+seek.value])
$('ticks').innerHTML=[date(rows[0]),('1 of '+rows.length),date({Date:rows[last].EndDate||rows[last].Date})].map(x=>'<span>'+x+'</span>').join('')
$('credit').textContent=journal.demo?'Demo itinerary  ·  Sample photos & estimated miles':'Through '+date({Date:rows[last].EndDate||rows[last].Date})+'  ·  Estimated miles'+(rows.some(r=>r.pics.some(p=>p.startsWith('sample/')))?'  ·  Includes sample photos':'')
document.onkeydown=e=>{
 if(photo.open){if(e.key.startsWith('Arrow'))light(picIndex+(e.key=='ArrowLeft'?-1:1));return}
 if(sheet.open||['INPUT','SELECT','AUDIO'].includes(e.target.tagName))return
 if(e.key=='Escape'){if(!$('player').hidden)hidePlayer();else home()}
 if(e.key==' '&&e.target.tagName!='BUTTON'){e.preventDefault();mode=='tour'?(recap?togglePlay():step(1)):start()}
 if(e.key=='ArrowRight')mode=='tour'?step(1):go(1)
 if(e.key=='ArrowLeft'&&mode=='tour')step(-1)
}
for(let d of [sheet,photo])d.onclick=e=>{if(e.target==d&&e.clientX<d.getBoundingClientRect().left||e.target==d&&e.clientX>d.getBoundingClientRect().right)d.close()}
counters('overview',rows);icons();document.fonts.ready.then(()=>dirty=true);requestAnimationFrame(frame)

// One copy of each city gallery, grouped by the itinerary that introduced it.
const groups=unique(rows.filter(r=>r.Folder&&r.Photos!=='No').map(r=>r.Folder)).map(key=>rows.find(r=>r.Folder===key&&r.Photos!=='No'))
const tripGalleries=groups.filter(r=>!['london','los-angeles'].includes(r.Folder))
const albumsByTrip=unique(tripGalleries.map(r=>r.Trip)).map(name=>({name,cities:tripGalleries.filter(r=>r.Trip===name)}))
const tripColor=t=>t==='London'?'#87ceff':'hsl('+((tripNames.indexOf(t)*137+193)%360)+' 85% 73%)'
function albumPicture(i,j){galleryRow=rows[i];light(j)}
function albums(selected=-1){
 const chips=albumsByTrip.map(({name},i)=>'<button aria-pressed="false" style="--ink:'+tripColor(name)+'" onclick="filterTrip('+i+')">'+esc(name)+'</button>').join('')
 const content=albumsByTrip.map(({name,cities},i)=>{
  const count=cities.reduce((n,r)=>n+r.pics.length,0)
  const citiesHTML=cities.map(r=>{
   const pics=r.pics.map((p,j)=>'<button class="snap" onclick="albumPicture('+r.i+','+j+')"><img loading="lazy" alt="'+esc(r.City)+' photo '+(j+1)+'" src="'+esc(p)+'"></button>').join('')
   return '<div class="albumCity"><div>'+flag(r)+' '+esc(r.City)+(r.pics[0]?.startsWith('sample/')?' · Sample photos':'')+'</div>'+(pics?'<div class="gallery">'+pics+'</div>':'<small>No photos yet</small>')+'</div>'
  }).join('')
  return '<article id="album'+i+'" class="album" style="--ink:'+tripColor(name)+'"><div class="albumTitle"><strong>'+esc(name)+'</strong><small>'+count+' photos</small></div>'+citiesHTML+'</article>'
 }).join('')
 openSheet('Photos','<p class="albumHint">Select a trip to see just its photos. Choose <strong>All trips</strong> to see every album.</p><div id="chips"><button style="--ink:#89cdff" onclick="filterTrip(-1)" aria-pressed="true">All trips</button>'+chips+'</div><div id="visibleCount"></div>'+content,'wide')
 filterTrip(selected)
}
function filterTrip(selected){
 const chips=$('chips')
 chips.dataset.active=String(selected)
 chips.children[0].setAttribute('aria-pressed',String(selected===-1))
 let count=0
 albumsByTrip.forEach(({cities},i)=>{
  const show=selected===-1||selected===i
  $('album'+i).hidden=!show
  chips.children[i+1].setAttribute('aria-pressed',String(i===selected))
  if(show)count+=cities.reduce((n,r)=>n+r.pics.length,0)
 })
 $('visibleCount').textContent=count+' photo'+(count===1?'':'s')+' · '+(selected===-1?albumsByTrip.length+' albums':albumsByTrip[selected].name)
}
const isoDay=d=>d.toISOString().slice(0,10)
const arrival=r=>r.Arrival?.slice(0,10)||r.Date
const calendarStart=arrival(rows[1])
function calendarName(r){
 if(r.Code==='MA')return 'Morocco'
 return ({Funchal:'Madeira',Valletta:'Malta','Andorra la Vella':'Andorra'})[r.City]||r.City
}
function dayPlan(key){
 const prior=rows.filter(r=>arrival(r)<key).at(-1)
 const legs=rows.filter(r=>r.Date===key||arrival(r)===key)
 const places=legs.filter(r=>r.Type==='visit'||r.Type==='excursion'||r.Type==='start')
 const transfer=legs.filter(r=>r.Type==='layover'&&arrival(r)===key)
 const lastPlace=legs.filter(r=>arrival(r)===key&&r.Type!=='loop').at(-1)||prior
 const city=places.at(-1)||(legs.some(r=>r.Type==='home'&&r.Date<key)?lastPlace:prior)||lastPlace
 const title=calendarName(city)
 const trip=city.Type==='home'?'London':city.Trip
 const route=[prior&&prior.Type!=='start'?calendarName(prior):null,...legs.filter(r=>arrival(r)===key&&r.Type!=='loop'&&!r.City.includes('Airport')&&r.Type!=='layover').map(calendarName)].filter(Boolean).filter((x,i,a)=>x!==a[i-1])
 const overnight=legs.find(r=>r.Date===key&&arrival(r)>key)
 if(!route.length)route.push(title)
 const label=route.join(' → ')+(overnight?' · Overnight to '+overnight.City:'')+(transfer.length?' · Via '+transfer.map(r=>r.City).join(', '):'')
 return {title,trip,label,city}
}
function calendarPage(){
 const months=[8,9,10,11].map((m,index)=>{
  const first=new Date(Date.UTC(2026,m,1)),offset=(first.getUTCDay()+6)%7
  const size=new Date(Date.UTC(2026,m+1,0)).getUTCDate()
  let cells=['M','T','W','T','F','S','S'].map(x=>'<small>'+x+'</small>').join('')+'<span></span>'.repeat(offset)
  for(let n=1;n<=size;n++){
   const key=isoDay(new Date(Date.UTC(2026,m,n)))
   if(key<calendarStart||key>(rows[last].EndDate||rows[last].Date)){cells+='<span class="off">'+n+'</span>';continue}
   const d=dayPlan(key)
   cells+='<button class="day '+(d.trip==='London'?'homeDay':'awayDay')+'" style="--ink:'+tripColor(d.trip)+'" title="'+esc(d.label)+'" data-day="'+key+'" onclick="selectDay(this)"><b class="dayNumber">'+n+'<i role="img" aria-label="'+esc(d.city.Country)+'">'+flag(d.city)+'</i></b><span>'+esc(d.title)+'</span></button>'
  }
  return '<section class="month"><h3>'+['September','October','November','December'][index]+'</h3><div class="days">'+cells+'</div></section>'
 }).join('')
 openSheet('Calendar','<div id="dayInfo" aria-live="polite">Fall 2026 · Select a day to see the route</div><div class="months">'+months+'</div>','wide')
}
function selectDay(button){
 const key=button.dataset.day,d=dayPlan(key)
 sheet.querySelector('.chosen')?.classList.remove('chosen');button.classList.add('chosen')
 $('dayInfo').innerHTML='<strong style="color:'+tripColor(d.trip)+'">'+flag(d.city)+' '+date({Date:key})+' · '+esc(d.trip)+'</strong><div>'+esc(d.label)+'</div>'
}

// Each optional album can replace its legacy entry without changing site or itinerary files.
function applyAlbum(key,album){
 const prefix='photos/'+key+'/'
 if(!Array.isArray(album?.photos)||!album.photos.length||album.photos.length>10||
 !album.photos.every((p,i)=>[prefix+String(i+1).padStart(2,'0')+'.webp',prefix+String(i+1).padStart(2,'0')+'.jpg'].includes(p))||
 ![prefix+'cover.webp',prefix+'cover.jpg'].includes(album.cover?.src))return
 for(const r of rows)if(r.Folder===key&&r.Photos!=='No'){
  r.pics=album.photos;r.cover=album.cover.src
 }
}
async function loadAlbums(){
 const pending=groups.slice()
 async function worker(){
  while(pending.length){
   const {Folder:key}=pending.shift()
   try{
    const response=await fetch('photos/'+key+'/album.json',{cache:'no-cache'})
    if(response.ok)applyAlbum(key,await response.json())
   }catch{} // Missing city files use the original gallery.
  }
 }
 await Promise.all(Array.from({length:5},worker))
 if(mode==='tour'&&(progress===1||rows[idx].Type==='loop'))showCard()
 if(sheet.open&&$('chips')){
  const scroll=sheet.scrollTop,selected=Number($('chips').dataset.active)
  albums(selected);sheet.scrollTop=scroll
 }
 if(!rows.some(r=>r.pics.some(p=>p.startsWith('sample/'))))$('credit').textContent=$('credit').textContent.replace('  ·  Includes sample photos','')
}
if(location.protocol!=='file:')loadAlbums()
