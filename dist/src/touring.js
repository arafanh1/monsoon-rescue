import {clamp, smooth} from './flight.js'
import {distance,icon} from './interface.js'
import {keyHint} from './keymap.js'

// The odometer follows the actual road centreline. A drive is independent
// of story triggers, including at the two stops shared with Two Skips.
const stops=[
  {name:'Kora Base',s:19,angle:-2.76,subject:'The rescue helicopter',focus:[0,-7.6],start:-1.21,rise:-.05},
  {name:'Cedar Pass',s:174,angle:.39,subject:'Twin snow peaks',start:.56,rise:.16},
  {name:'Kora River',s:540,angle:1.2,subject:'Pines along the riverbank',start:-.94,rise:.045},
  {name:'Tal Bridge',s:722,angle:-.02,subject:'Red trusses and their reflections',start:1.14,rise:-.04},
  {name:'Upper Kora',s:942,angle:-2.82,subject:'The bend above the crossing',start:-.71,rise:.05},
  {name:'Tal Tea House',s:1197,angle:1.23,subject:'The tea shop balcony',focus:[1200,8.19],start:1.32,rise:.12}
]
const jobs=[
  [2,'First aid for the trail crew'],
  [5,'Supplies for Tal village'],
  [0,'Tea for the night shift'],
  [1,'A radio for the ranger'],
  [4,'Tools for the road crew'],
  [5,'Mail for the tea house']
]
const views=[1,2,3,4,5,0]
const lower=7, upper=1230, radius=14
const labels={cruise:'Free drive',courier:'Valley courier',scenic:'Photo trail'}
const day=['Daylight','Golden hour','Blue hour']
const key=name=>'<kbd>'+keyHint(name)+'</kbd>'
const nearest=s=>stops.reduce((a,b)=>Math.abs(b.s-s)<Math.abs(a.s-s)?b:a)
function target(a){
  if(a.tour==='courier')return stops[jobs[a.stats.jobs%jobs.length][0]]
  if(a.tour==='scenic')return stops[views[a.stats.photos%views.length]]
  return a.dir===1?stops.find(p=>p.s>a.s+3)||stops.at(-1):stops.findLast(p=>p.s<a.s-3)||stops[0]
}
function report(a,text,seconds=3.2){
  a.notice=text
  a.expires=a.t+seconds
}
export function startDrive(a,id,options){
  const reuse=a.phase==='roam',unlock=a.phase==='end'
  const stats=reuse?a.stats:{km:0,jobs:0,photos:0,...options.stats}
  const tour=Object.hasOwn(labels,id)?id:'cruise'
  Object.assign(a,{
    phase:'roam',tour,stats,driving:true,t:0,steer:0,braking:true,
    s:reuse?a.s:unlock?1200:12,side:reuse?a.side:unlock?-1.62:1.62,
    dir:reuse?a.dir:unlock?-1:1,speed:0,automatic:false,flip:0,
    pending:false,handoff:null,photo:false,pan:0,savePhoto:false,flash:0,
    day:reuse?a.day:unlock?1:0,light:reuse?a.light:unlock?1:0,
    notified:stats.km,expires:0,unlock
  })
  const goal=target(a)
  if(tour!=='cruise'&&Math.abs(goal.s-a.s)>radius)a.dir=Math.sign(goal.s-a.s)
  a.target=goal.s
  if(unlock)report(a,'Two Skips complete  /  Free drive',6)
}
export function saveDrive(a,options){
  if(a.phase==='roam') {
    options.onTourProgress?.({...a.stats})
    a.notified=a.stats.km
  }
}
function turn(a){
  a.pending=false
  a.flip=.68
  a.speed=a.steer=0
  a.braking=true
  a.flipped=false
}
const panError=a=>Math.atan2(Math.sin(a.bearing-a.pan),Math.cos(a.bearing-a.pan))
const aligned=a=>Math.abs(panError(a))<=.155
export function drive(a,keys,dt,options){
  a.clock+=dt
  a.t+=dt
  a.flash=Math.max(0,a.flash-4*dt)
  const tap=k=>keys.delete(k)
  const press=(one,two)=>keys.has(one)||keys.has(two)
  const up=press('KeyW','ArrowUp'),back=press('KeyS','ArrowDown')
  const wheel=+press('KeyD','ArrowRight')-press('KeyA','ArrowLeft')
  const brake=keys.has('Space')
  if(tap('KeyT')){
    a.day=(a.day+1)%3
    report(a,day[a.day],1.7)
  }
  a.light+=(a.day-a.light)*(1-Math.exp(-dt*2.2))
  const action=tap('KeyE'),photoKey=tap('KeyP'),turnKey=tap('KeyQ'),cruise=tap('KeyF')
  if(a.handoff){
    if(a.t-a.handoff.start<3.15&&!action&&!up&&!back)return
    a.handoff=null
    if(action)return
  }
  if(a.flip>0){
    a.flip=Math.max(0,a.flip-dt)
    if(!a.flipped&&a.flip<=.34){
      // Lateral position is in road coordinates, independent of heading.
      a.dir*=-1
      a.flipped=true
    }
    return
  }
  const spot=target(a)
  const delta=spot.s-a.s,range=Math.abs(delta),ahead=delta*a.dir
  const arrived=range<=radius, task=a.tour!=='cruise'
  a.target=spot.s
  if(a.photo){
    a.pan+=wheel*dt*(a.framing?.91:1.42)
    if(up||back||brake||action&&!a.framing){a.photo=a.framing=false;a.pan=0;return}
    if(a.framing&&(action||photoKey)){
      if(!aligned(a)){report(a,'Pan towards the marker',1.2);return}
      a.framing=false
      a.flash=1
      a.stats.photos++
      saveDrive(a,options)
      report(a,a.stats.photos%6===0?'Six views complete  /  New trail ready':'Captured  /  '+spot.name)
    }
    if(photoKey)a.savePhoto=true
    return
  }
  if(turnKey)a.pending=true
  if(cruise){
    a.automatic=!a.automatic
    report(a,a.automatic?'Cruise control on':'Cruise control off',1.6)
  }
  if(back||brake)a.automatic=false
  if(action||photoKey){
    if(Math.abs(a.speed)>1.5)report(a,'Stop to interact',1.9)
    else if(a.tour==='courier'&&arrived&&action){
      a.automatic=false
      a.speed=0
      a.handoff={start:a.t,s:spot.s,name:spot.name}
      a.stats.jobs++
      saveDrive(a,options)
      const next=target(a)
      if((next.s-a.s)*a.dir<0)a.pending=true
      report(a,'Delivered at '+spot.name+'  /  '+a.stats.jobs+' complete')
      return
    }else if(!action||!task||a.tour==='scenic'&&arrived){
      a.speed=0
      a.automatic=false
      a.photo=true
      a.photoSpot=nearest(a.s)
      a.framing=a.tour==='scenic'&&arrived
      a.bearing=options.bearing?.(a,a.photoSpot)??a.photoSpot.angle
      const reverse=a.stats.photos%12>=6?-1:1
      a.pan=a.bearing-(a.framing?a.photoSpot.start*reverse:0)
      a.savePhoto=!action&&!a.framing
      if(a.framing)a.expires=0
      else report(a,'Photo mode',1.5)
      return
    }else report(a,'Drive to '+spot.name,1.6)
  }
  let desire=brake||a.pending?0:back?-7:up?27:a.automatic?16:0
  const edge=a.dir===1?upper-a.s:a.s-lower
  const assist=a.automatic&&task&&ahead>=-1&&ahead<65&&desire>0
  const limit=assist?Math.min(edge,Math.max(0,ahead)):edge
  desire=Math.min(desire,Math.sqrt(Math.max(0,15*limit)))
  if(assist&&ahead<.7){
    desire=0
    a.automatic=false
  }
  // Bends pull the tyres towards the outside shoulder at speed. Cruise
  // control also steers, while a manual driver has to follow the curve.
  const curve=options.bend?.(a.s)||0
  const skid=a.automatic?0:curve*Math.min(25,a.speed*a.speed*.046)
  if(Math.abs(a.side)>2.55&&desire>10&&!a.automatic)desire=10
  a.braking=brake||a.pending||desire<a.speed-.1
  const rate=brake?19:a.pending?16:assist||edge<65||Math.sign(desire)===-Math.sign(a.speed)?11:desire===0?4.5:6.3
  a.speed+=clamp(desire-a.speed,-dt*rate,dt*rate)
  a.steer+=(wheel-a.steer)*(1-Math.exp(-dt*6.3))
  let travel=a.speed*dt
  if(assist&&travel>=ahead&&ahead>=0){travel=ahead;a.speed=0;a.automatic=false}
  const previous=a.s
  a.s=clamp(a.s+travel*a.dir,lower,upper)
  if(Math.abs(previous-a.s)<.0001&&a.speed<0)a.speed=0
  a.side=clamp(a.side+(a.s-previous)*a.steer*.257-Math.abs(travel)*skid,-2.73,2.73)
  if(a.automatic&&!wheel)a.side+=(1.52*a.dir-a.side)*(1-Math.exp(-dt*1.25))
  a.stats.km+=Math.abs(a.s-previous)/1000
  if(a.stats.km-a.notified>.05)saveDrive(a,options)
  if(edge<.25&&desire>=0&&!back||a.pending&&Math.abs(a.speed)<.25)turn(a)
}

export function tourUI(el,roadAt) {
  const hud=document.createElement('section')
  hud.className='carTour'
  hud.hidden=true
  const path=[]
  for(let i=0;i<=1240;i+=8){
    const p=roadAt(i)
    path.push((i?'L':'M')+(12+i*.25).toFixed(1)+' '+(19+(.36*(p.x-24))).toFixed(1))
  }
  hud.innerHTML=`
  <div class="trip"><small></small><div class="place"><b></b><span></span></div><p></p></div>
  <div class="tourTime"></div>
  <div class="tourGuide"><div class="guideText"></div><div class="guideKeys"></div></div>
  <div class="route"><svg viewBox="0 0 334 50" aria-hidden="true"><path d="${path.join('')}" />
    ${stops.map(p=>`<circle cx="${12+p.s*.25}" cy="${19+.36*(roadAt(p.s).x-24)}" r="2.45"/>`).join('')}
    <g class="destination"><rect x="-5.5" y="-5.5" width="11" height="11" transform="rotate(45)"/></g>
    <g class="driver"><path d="M9,0L-7,-7L-4,0L-7,7Z"/></g></svg>
    <div><span>Kora</span><b></b><span>Tal</span></div>
  </div>
  <div class="carPhoto"><i></i><i></i><i></i><i></i></div>
  <div class="lensFlash"></div>`
  el.appendChild(hud)
  const q=s=>hud.querySelector(s)
  const text=(s,v)=>{const node=q(s);if(node.textContent!==v)node.textContent=v}
  const html=(s,v)=>{const node=q(s);if(node.markup!==v){node.innerHTML=v;node.markup=v}}
  const transform=(selector,s,angle=0)=>{
    const p=roadAt(s)
    q(selector).setAttribute('transform','translate('+(12+s*.25)+' '+(19+.36*(p.x-24))+') rotate('+angle+')')
  }
  const controls=key('W')+' Drive　'+key('S')+' Reverse　'+key('A')+key('D')+' Steer　'+key('Space')+' Brake'
  const short=key('F')+' Cruise　'+key('Q')+' Turn　'+key('T')+' Light'
  const photoKeys=key('A')+key('D')+' Pan　'+key('P')+' Save JPG　'+key('E')+' Back'
  return (a)=>{
    hud.hidden=false
    const stop=target(a),range=Math.abs(a.s-stop.s)
    const lost=(stop.s-a.s)*a.dir< -radius,near=range<=radius,stopped=Math.abs(a.speed)<1.5
    const cruising=a.tour==='cruise',delivery=a.tour==='courier'
    const touch=document.body.classList.contains('touchOn')
    const photo=a.photo
    const ordinal=delivery?a.stats.jobs-(a.handoff?1:0):a.stats.photos
    hud.classList.toggle('framed',photo)
    hud.classList.toggle('receiving',!!a.handoff)
    hud.classList.toggle('unlocked',a.unlock&&a.t<6)
    hud.classList.toggle('done',a.expires>a.t)
    text('.trip small',photo?'Camera   /   '+day[a.day]:labels[a.tour]+(cruising?'   /   Kora Valley':'   /   '+(1+ordinal%6)+' of 6'))
    text('.place b',a.handoff?a.handoff.name:photo?a.photoSpot.name:stop.name)
    text('.place span',a.handoff?'Delivered':photo?'':near&&!cruising?'Here':distance(range))
    text('.trip p',a.handoff?'Supplies received':photo?(a.framing?a.photoSpot.subject:''):cruising?(a.automatic?'Cruise control on':(touch?'Pause to switch activities':'Explore both ways  ·  Esc for activities')):delivery?jobs[ordinal%6][1]:'Frame '+stop.subject.toLowerCase())
    text('.route b',a.stats.km.toFixed(2)+' km')
    text('.tourTime',day[a.day])
    transform('.driver',a.s,(a.dir<0?180:0)+roadAt(a.s).yaw*180/Math.PI)
    transform('.destination',stop.s)
    let hint=short
    if(a.handoff)hint=key('E')+' Continue'
    else if(photo&&a.framing)hint=(aligned(a)?key('E')+' Take shot':panError(a)>0?key('D')+' Pan right ›':key('A')+' ‹ Pan left')+'　'+key('Space')+' Back'
    else if(photo)hint=photoKeys
    else if(a.flip>0||a.pending)hint='Turning around'
    else if(!cruising&&near)hint=stopped?key('E')+(delivery?' Deliver supplies':' Take photograph'):'Stop to '+(delivery?'deliver':'take a photo')
    else if(!cruising&&lost)hint=key('Q')+' Turn around for '+stop.name
    else if(!cruising&&range<64)hint=a.automatic?'Slowing for '+stop.name:key('Space')+' Brake for '+stop.name
    else if(Math.abs(a.side)>2.55&&!stopped)hint=key(a.side*a.dir>0?'A':'D')+' Steer off the shoulder'
    else if(stopped&&cruising)hint=key('E')+' Photo mode　'+short
    else if(a.automatic)hint=key('F')+' Cancel cruise　'+key('Space')+' Brake　'+key('T')+' Light'
    const finder=q('.carPhoto')
    finder.classList.toggle('aiming',!!(photo&&a.framing))
    if(photo&&a.framing){
      finder.classList.toggle('aligned',aligned(a))
      finder.style.setProperty('--marker',clamp(.5+panError(a)*.85,.04,.96)*100+'%')
    }
    html('.guideKeys',hint)
    const message=a.handoff?'':a.expires>a.t?a.notice:touch?(a.framing?(aligned(a)?'Take photo':panError(a)>0?'Pan right ›':'‹ Pan left'):near&&stopped&&!cruising&&!photo?'Tap Interact':''):!photo&&stopped&&(cruising||!near)?controls:''
    html('.guideText',message)
    q('.lensFlash').style.opacity=String(a.flash*.64)
    el.classList.toggle('inCamera',photo)
    el.querySelector('.shade').style.opacity=String(a.flip?1-smooth((Math.abs(.34-a.flip)-.035)/.275):1-smooth(a.t/.55))
    el.querySelector('.pace b').textContent=(a.speed<-.1?'R  ':'')+Math.round(Math.abs(a.speed)*3.6)
  }
}
