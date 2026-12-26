import {dailySet,edition} from './missions'
import {DAY} from './model'

// Offline fixture generator. No production database, user traffic or live fares.
export function flightStudy() {
  const csv=['date,position,flight,to,departure_utc,stops,seats,price,min_seats,before_utc']
  const gaps:Record<number,number>={}
  let total=0,optimum=0,misses=0
  for(let i=0;i<365;i++) {
    const day=edition(Date.UTC(2026,0,1)+i*DAY)
    const {flights,to,minSeats,before}=dailySet(day)
    for(const [index,f] of flights.entries()) {
      csv.push([day,index+1,f.flight,to,f.departure,f.stops,f.seats,f.price,minSeats,before].join(','))
    }
    const eligible=flights.filter(f=>f.stops===0 && f.seats>=minSeats && f.departure<before)
    const first=eligible[0].price
    const lowest=Math.min(...eligible.map(f=>f.price))
    const gap=first-lowest
    gaps[gap]=(gaps[gap]??0)+1
    total+=first
    optimum+=lowest
    if(gap) misses++
  }
  return {csv:csv.join('\r\n')+'\r\n',summary:{lists:365,options:csv.length-1,misses,total,optimum,extra:total-optimum,gaps}}
}
