// Extra assignments reward different flying skills without ever blocking rescue.
import { dist, landmarks, pads, tell, bearing, angle } from './flight.js'

const bridge = () => landmarks[1]
const supply = () => pads[2]
export const assignments = [
  ['Precision lift', 'Winch from 10–20 m above the ledge, within 12 m of the hiker.'],
  ['Flood report', 'Hold Q for 2 seconds within 100 m of Tal Bridge before delivering the medicine.'],
  ['Family escort', 'Land to board the family together. Keep the helicopter undamaged on the way home.'],
  ['Long-range fix', 'Use thermal vision to find the crew from at least 140 m away.'],
  ['Backup power', 'Land at East LZ first to collect a spare generator for the clinic.'],
]
export function extraPoint(f) {
  if (f.stage !== 'site' || f.extra) return null
  return f.index === 1 ? bridge() : f.index === 4 ? supply() : null
}
export const completed = f => !!f.extra && (f.index !== 2 || f.damage <= f.escortDamage)
export function tryExtra(f, keys, dt) {
  if (!f.task || f.fail || f.extra || !['site','search'].includes(f.stage)) return
  let report
  const range=dist(f,f.task)
  switch(f.index){
    case 0:
      if (f.lock === 1 && f.agl>=10 && f.agl<=20 && range<=12) report='Precision lift'
      break
    case 1:
      if (!f.landed && dist(f,bridge())<=100 && keys.has('KeyQ')) {
        f.transmit=(f.transmit||0)+dt
        if (f.transmit >= 1.9999) report='Flood report received'
      } else f.transmit=0
      break
    case 2:
      if (f.arrival?.kind==='rescue') {
        f.escortDamage=f.damage
        report='Family aboard. Avoid damage on the return.'
      }
      break
    case 3:
      if (f.stage==='search' && f.thermal && range>=140 && range<200) report='Long-range thermal fix'
      break
    case 4:
      if (f.landed && dist(f,supply())<=21) report='Generator loaded. Continue to the clinic.'
      break
  }
  if(report){
    f.extra=true
    tell(f,report,5)
  }
}
export function extraHint(f,key) {
  if(f.index===2 && f.stage==='home' && f.extra)
    return completed(f)?'Family aboard  ·  Avoid damage for +500':'Family aboard  ·  Return to base'
  if(f.stage!=='site' || !f.task || f.extra)return ''
  if(f.index===0 && dist(f,f.task)<88) return 'Bonus  ·  Winch at 10–20 m, within 12 m'
  if(f.index===2 && dist(f,f.task)<130) return 'Bonus  ·  Land to board all four together'
  const p=extraPoint(f)
  if(!p)return ''
  const n=Math.round(dist(f,p))
  if(f.index===1 && n<=100)return 'Hold '+key('Q')+'  ·  Report flood  '+Math.floor((f.transmit||0)*50)+'%'
  if(f.index===4 && n<=27)return 'Land on H to load the generator'
  if(dist(f,f.task)<60)return ''
  const turn=Math.round(angle(bearing(f,p)-f.yaw)*180/Math.PI)
  const dir=Math.abs(turn)<4?'Ahead':Math.abs(turn)+'° '+(turn<0?'left':'right')
  return (f.index===1?'Bridge report':'Generator')+'  ·  '+n+' m  ·  '+dir
}
