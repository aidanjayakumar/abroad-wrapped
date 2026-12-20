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
 r.path=pathFor(prev,r);r.mi=+r.Miles||r.path.distance*3958.76;r.sum=total+=r.mi;r.pics=r.Photos=='No'?[]:journal.photos[r.Folder]||[];r.people=(r.People=='Solo'?'':r.People).split(';').map(x=>x.trim()).filter(Boolean)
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
 if(r.Type==='home')return i===1?1450:480
 if(r.Type==='finish')return 1900
 if(!['visit','excursion'].includes(r.Type)||r.Photos==='No')return 0
 return r.pics.length?2500:1750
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
function destination(i){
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
 if(!recap)return smooth(t)
 // Carry speed through connections. Ease to a stop only at destinations.
 const enter=i===1?1:hold(i-1)?0:rows[i].Mode==='plane'?.4:.85
 const leave=hold(i)?0:rows[i].Mode==='plane'?.4:.85
 return smooth(t)+t*(1-t)*((1-t)*enter-t*leave)
}
function stamp(){
 const r=rows[idx]
 const value=idx===last&&r.EndDate&&progress===1?date({Date:r.EndDate}):r.Type==='loop'?when(r):date(r)
 $('stamp').textContent=value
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
 seek.value=idx
 $('ticks').children[1].textContent=(idx+1)+' of '+rows.length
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
 card.innerHTML='<div class=kicker>'+esc(rows[idx].Trip===stop.City?'On the way':rows[idx].Trip)+'</div><h2>'+flag(stop)+' '+esc(stop.City)+'</h2><div id=inMotion></div>'
 connection()
 if(stop.pics.length&&(stop.Type!=='home'||stop.i===1)){const preload=new Image();preload.src=stop.pics[0]}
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
function step(d){if(!idx&&d<0)return;if(idx+d>last)return finish();navigate(Math.max(0,idx+d),d>0)}
function go(i,auto=false,animate=false,inRecap=auto){
 if(i===0&&auto){i=1;animate=true}
 setMode('tour');idx=i;playing=auto;frozen=false;let r=rows[i]
 recap=inRecap
 leg=animate?travelTime(i):0
 clock=0;progress=leg?0:1;updateTrack()
 counters('running',rows.slice(0,i+(leg?0:1)))
 showCard();controls();camera()
}
function camera(){
 const r=rows[idx],p=r.path(progress)
 const z0=!recap&&rows[idx-1]?.Type==='loop'?73:zoomAt(Math.max(0,idx-1)),z1=zoomAt(idx)
 const t=smooth(progress)
 let z=Math.exp((1-t)*Math.log(z0)+t*Math.log(z1))
 if(r.Type==='loop'){
  const q=smooth(Math.min(1,progress*4,recap?(1-progress)*4:1))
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
 if(recap&&progress<1&&!loop){motionCard();return}
 if(playing&&rows[idx].Type==='home'&&idx>1&&idx!==last){motionCard();return}
 card.classList.toggle('london',rows[idx].City=='London')
 let r=rows[display],next=visitEnd(r),flying=progress<1&&!loop,days=next&&r.Type=='visit'?duration(r,next):1
 let info=r.Type=='layover'?'Layover':r.Type=='home'?'Home base':r.people.length?esc(r.people.join(', ')):r.Type==='excursion'?'Day out':r.People=='Solo'?'Solo':r.Type=='visit'?esc(r.Country):esc(r.Trip)
 card.innerHTML=(!flying&&r.pics.length?'<img id=slide alt="'+esc(r.City)+'" src="'+esc(r.pics[0])+'" onclick="detail(idx)">':'')+'<div class=kicker style="margin-top:10px">'+esc(r.Type==='excursion'?'From London':r===rows[last]&&r.EndDate?'Final days in London':r.Trip)+'</div><h2>'+flag(r)+' '+esc(r.City)+'</h2><p>'+when(r)+(days>1?' – '+date(next):'')+' · '+info+'</p><div class=row><small>'+icon(modes[r.Mode])+' '+esc(r.From&&r.To?r.From+' – '+r.To:r.Mode=='start'?'Departure':r.Mode.toUpperCase())+'</small><button class=primary onclick="detail(idx)">'+(r.pics.length?'View photos':'Details')+'</button></div>'
 let trip=tripNames.indexOf(r.Trip)
 if(!recap&&!flying)card.insertAdjacentHTML('beforeend','<div class="row jump">'+(trip?'<button onclick="jumpTrip(-1)">Previous trip</button>':'<span></span>')+(trip<tripNames.length-1?'<button onclick="jumpTrip(1)">Next trip</button>':'<button onclick="finish()">Finale</button>')+'</div>')
 icons()
}
function frame(now){
 const dt=Math.min(250,Math.max(0,now-previous));previous=now
 let moving=drag
 if(mode==='tour'&&!sheet.open&&(playing||(!recap&&progress<1))){
  clock+=dt*rate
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
   $('running').querySelector('b').textContent=fmt(r.sum-r.mi*(1-progress))
   if(t===1){
    award(r);stamp()
    counters('running',rows.slice(0,idx+1))
    if(r.Type!=='loop')showCard()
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
function openSheet(title,html){pause();sheet.innerHTML='<div class=row><h2>'+title+'</h2><button aria-label="Close" onclick="sheet.close()">'+icon('x')+'</button></div>'+html;sheet.showModal();sheet.scrollTop=0;icons()}
let galleryRow
function detail(i){
 const original=i
 if(rows[i].Type==="loop")i--
 galleryRow=rows[i]
 let r=rows[i],n=visitEnd(rows[i]),pics=r.pics
 if(mode!='tour'||original!=idx||progress<1&&rows[idx].Type!=='loop')go(i)
 let text=r.Type=='layover'?'Layover':r.Type=='home'?'Home base':r.people.length?esc(r.people.join(', ')):r.Type==='excursion'?'Day out':r.People=='Solo'?'Solo':r.Type=='visit'?esc(r.Country):esc(r.Trip)
 openSheet(flag(r)+' '+esc(r.City),'<p>'+esc(r.Country)+' · '+when(r)+(n&&r.Type=='visit'&&r.Date!=n.Date?' – '+date(n):'')+'<br>'+text+'</p>'+(r.Mode=='plane'?'<p>'+[r.From+' – '+r.To,r.Airline+' '+r.Flight,r.Aircraft,r.Departure?.slice(11)+' → '+r.Arrival?.slice(11)+' local',r.SeatType,r.ExtraLegroom=='Yes'?'Extra legroom':'',arrivalNote(r)].filter(x=>x?.trim()).map(esc).join(' · ')+'</p>':'')+'<div class=gallery>'+pics.map((src,j)=>'<img tabindex="0" alt="'+esc(r.City)+' photo '+(j+1)+'" src="'+esc(src)+'" onclick="light('+j+')" onkeydown="if(event.key===\'Enter\')light('+j+')">').join('')+'</div>'+(pics.length?'':r.Photos=='No'?'':'<small>Photos to come</small>'))
}
let picIndex=0
function light(j){let pics=galleryRow.pics;picIndex=(j+pics.length)%pics.length;photo.innerHTML='<img src="'+esc(pics[picIndex])+'" alt="'+esc(rows[idx].City)+'"><button onclick="light(picIndex-1)" aria-label="Previous photo">'+icon('chevron-left')+'</button>'+(picIndex+1)+' / '+pics.length+'<button onclick="light(picIndex+1)" aria-label="Next photo">'+icon('chevron-right')+'</button><button onclick="photo.close()" aria-label="Close photo">'+icon('x')+'</button>';photo.showModal();icons()}
function entry(r){return '<button class=entry onclick="go('+r.i+')">'+(r.pics.length?'<img alt="" src="'+esc(r.pics[0])+'">':icon(modes[r.Mode]))+'<div>'+flag(r)+' '+esc(r.City)+'<small>'+when(r)+' · '+esc(r.Type=='layover'?'Layover':r.Type=='loop'?'Madeira drive':r.Mode)+'</small></div><span>'+esc([r.From,r.To].filter(Boolean).join(' – '))+'</span></button>'}
function trips(person=-1){
 let options=[['Companion',names],['Month',unique(rows.map(r=>r.Date.slice(0,7)))],['Transport',['plane','train','bus','car']],['Country',unique(rows.map(r=>r.Country))],['Group',['Solo','With friends']],['Airline',unique(rows.map(r=>r.Airline).filter(Boolean))]]
 openSheet('Trips','<div class=filters>'+options.map(([k,a],i)=>a.length?'<select id=f'+i+' aria-label="'+k+'" onchange="listing()"><option value="">'+k+'</option>'+a.map(x=>'<option>'+esc(x)+'</option>').join('')+'</select>':'').join('')+'</div><div id=listing></div>')
 if(person>=0)$('f0').value=names[person];listing()
}
let matches
function listing(){
 let f=Array.from({length:6},(_,i)=>$('f'+i)?.value||'')
 matches=rows.filter(r=>(!f[0]||r.people.includes(f[0]))&&r.Date.startsWith(f[1])&&(!f[2]||r.Mode==f[2])&&(!f[3]||r.Country==f[3])&&(!f[4]||(r.people.length?'With friends':r.People=='Solo'?'Solo':'')==f[4])&&(!f[5]||r.Airline==f[5]))
 $('listing').innerHTML=matches.length?'<div class=row><small>'+unique(matches.map(r=>r.Trip)).length+' itineraries · '+fmt(counts(matches)[0])+' mi</small><button onclick="mapMatches()">Show on map</button></div>'+unique(matches.map(r=>r.Trip)).map(t=>'<div class=row><h3>'+esc(t)+'</h3><button onclick="go('+rows.find(r=>r.Trip==t).i+',true,true)">Play from here</button></div>'+matches.filter(r=>r.Trip==t).map(entry).join('')).join(''):'<p>No matching stops.</p>';icons()
}
function mapMatches(){explore();if(matches.some(r=>r.City=='Los Angeles'))cam=[-52,52,.39];filter=new Set(matches.map(r=>r.i));if(matches.length==1)cam=[...matches[0].path(.5),Math.min(2,0.46/Math.max(matches[0].path.distance,.01))]}
function shared(n){return rows.filter(r=>r.people.includes(n))}
function tripCount(n){return unique(shared(n).map(r=>r.Trip)).length}
names.sort((a,b)=>tripCount(b)-tripCount(a)||a.localeCompare(b))
function friends(){
 const groups=allTrips.filter(t=>rows.some(r=>r.Trip===t&&r.people.length))
 const cards=names.map((n,i)=>{
 const trips=tripCount(n),cities=unique(shared(n).filter(r=>r.Type=='visit').map(r=>r.City))
 return '<button class="friend" onclick="profile('+i+')"><b style="--hue:'+((204+i*39)%360)+'">'+esc(n[0])+'</b><span>'+esc(n)+'<small>'+trips+(trips===1?' trip':' trips')+' · '+cities.length+(cities.length===1?' city':' cities')+'</small></span>'+icon('chevron-right')+'</button>'
 }).join('')
 openSheet('Friends','<p>'+names.length+' friends across '+groups.length+' group trips</p><div class="friends">'+cards+'</div>')
}
function sharedTripCard(trip,legs){
 const stops=legs.filter(r=>r.Type==='visit')
 const first=stops[0]||legs[0],cities=unique(stops.map(r=>r.City))
 const title=trip==='Barcelona & Andorra'&&cities.length===1?(first.Code==='AD'?'Andorra':'Barcelona'):trip
 const start=date(legs[0]),end=date(legs.at(-1))
 const dates=start===end?start:start+' – '+end
 const flags=unique(stops.map(flag)).join(' ')
 const links=unique(stops.map(r=>r.City)).map(city=>{
  const r=stops.find(stop=>stop.City===city)
  return '<button onclick="go('+r.i+')">'+esc(city)+'</button>'
 }).join('<span aria-hidden="true"> · </span>')
 return '<article class="sharedTrip"><button class="openTrip" onclick="go('+first.i+')"><span>'+flags+' '+esc(title)+'</span><small>'+dates+'</small>'+icon('chevron-right')+'</button>'+
 (cities.length>1||cities[0]!==title?'<div class="tripCities">'+links+'</div>':'')+'</article>'
}
function profile(i){
 const n=names[i],legs=shared(n),trips=unique(legs.map(r=>r.Trip))
 const cities=unique(legs.filter(r=>r.Type==='visit').map(r=>r.City))
 const cards=trips.map(t=>sharedTripCard(t,legs.filter(r=>r.Trip===t))).join('')
 openSheet(esc(n),'<p>'+trips.length+' shared '+(trips.length===1?'trip':'trips')+' · '+cities.length+' '+(cities.length===1?'city':'cities')+'</p><section><button class=primary onclick="matches=shared(names['+i+']);mapMatches()">Shared routes</button><button onclick="friends()">All friends</button></section><div class="sharedTrips">'+cards+'</div>')
}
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
function stats(){
 let flights=rows.filter(r=>r.Mode=='plane').sort((a,b)=>b.mi-a.mi),costs=rows.filter(r=>r.CostUSD!==''),labels=['Miles','Countries','Cities','Flights','Trips','Days abroad']
 let metrics=counts().map((n,i)=>[fmt(n),labels[i]])
 for(let m of ['plane','train','bus','car'])metrics.push([fmt(counts(rows.filter(r=>r.Mode==m))[0]),'Miles by '+m])
 metrics.push([unique(flights.flatMap(r=>[r.From,r.To]).filter(Boolean)).length,'Airports'],[unique(flights.map(r=>r.Airline).filter(Boolean)).length||'—','Airlines'],[costs.length?'$'+fmt(d3.sum(costs,r=>+r.CostUSD)):'—','Recorded spend'])
 let carriers=flights.map(r=>r.Airline).filter(Boolean),fav=unique(carriers).sort((a,b)=>carriers.filter(x=>x==b).length-carriers.filter(x=>x==a).length)[0]
 let group=allTrips.filter(t=>rows.some(r=>r.Trip==t&&r.people.length)).length
 metrics.push([allTrips.filter(t=>rows.some(r=>r.Trip==t&&r.People=='Solo')&&!rows.some(r=>r.Trip==t&&r.people.length)).length,'Confirmed solo trips'],[group,'Group trips'],[esc(fav||'—'),'Top airline'])
 let spent=unique(costs.map(r=>r.Trip)).map(t=>'<div class=row><span>'+esc(t)+'</span><b>$'+fmt(d3.sum(costs.filter(r=>r.Trip==t),r=>+r.CostUSD))+'</b></div>').join('')
 openSheet('Semester stats',flightPanel(flights)+'<h3>Travel totals</h3><div class=metrics>'+metrics.map(([n,t])=>'<div>'+n+'<small>'+t+'</small></div>').join('')+'</div><p style="margin-top:16px">Completed journeys only. Flight miles use airport distances. Ground routes and miles are approximate. London counts once. Connections and US endpoints are excluded.</p>'+(flights.length?'<h3>Longest flight</h3><p>'+esc(flights[0].From+' – '+flights[0].To)+' · '+fmt(flights[0].mi)+' mi</p><h3>Shortest flight</h3><p>'+esc(flights.at(-1).From+' – '+flights.at(-1).To)+' · '+fmt(flights.at(-1).mi)+' mi</p>':'')+(spent?'<h3>Spending by itinerary</h3>'+spent:'')+'<button onclick="finish()">Semester finale</button><a href="credits.txt" target="_blank">Credits</a>')
}
function finish(k=0){
 let c=counts(),top=[...names].sort((a,b)=>unique(shared(b).map(r=>r.Trip)).length-unique(shared(a).map(r=>r.Trip)).length)[0]
 if(allTrips.some(n=>!rows.some(r=>r.Trip==n&&r.People)))top=null
 let frames=[[fmt(total)+' miles',(total/24901).toFixed(2)+' times around the Earth'],[c[1]+' countries',c[2]+' cities across '+c[4]+' trips'],...(top?[[esc(top),'Most frequent travel companion · '+unique(shared(top).map(r=>r.Trip)).length+' trips']]:[]),[c[5]+' days','One semester abroad · '+date(rows[0])+' – '+date({Date:rows[last].EndDate||rows[last].Date})]]
 explore();cam=[3,47,.86];openSheet('Abroad Wrapped 2026','<div class=big><strong>'+frames[k][0]+'</strong></div><p>'+frames[k][1]+'</p><section><button class=primary onclick="'+(k==frames.length-1?'start()':'finish('+(k+1)+')')+'">'+(k==frames.length-1?'Replay':'Next')+'</button><button onclick="explore()">Explore map</button></section>')
 clearTimeout(window.advance);if(k<frames.length-1)window.advance=setTimeout(()=>{if(sheet.open&&sheet.querySelector('.big'))finish(k+1)},3300/rate)
}
function jumpTrip(offset){
 let pos=tripNames.indexOf(rows[idx].Trip)+offset
 if(pos>=0&&pos<tripNames.length)go(rows.findIndex(r=>r.Trip==tripNames[pos]))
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
seek.max=last;seek.oninput=()=>navigate(+seek.value)
$('ticks').innerHTML=[date(rows[0]),('1 of '+rows.length),date({Date:rows[last].EndDate||rows[last].Date})].map(x=>'<span>'+x+'</span>').join('')
$('credit').textContent=journal.demo?'Demo itinerary  ·  Sample photos & estimated miles':'Through '+date({Date:rows[last].EndDate||rows[last].Date})+'  ·  Estimated miles  ·  Sample photos'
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
