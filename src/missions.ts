import {DAY, type Task} from './model'
import {bad, keys} from './http'

export const taskDetails={
  form:{skill:'Form filling',title:'Practice form filling for browser automation',description:'Fill a shipping form with a fictional parcel ID, destination, delivery speed and handling instructions.'},
  table:{skill:'Data extraction',title:'Sample HTML table for web scraping practice',description:'Filter a cargo table and add up matching shipments. Compare HTML, CSV and JSON from the same dataset.'},
  booking:{skill:'Multi-step booking',title:'Mock flight booking for browser agents',description:'Find the cheapest eligible flight, review the itinerary and confirm a simulated booking. No real tickets or payments.'}
}
export const edition=(now=Date.now())=>new Date(now).toISOString().slice(0,10)
export const ports=['Europa','Titan','Callisto','Mars','Triton','Phobos']
export const services=['Standard','Express','Overnight']
const labels=['NOVA','LUNA','ORBIT','HALO','COMET','SOLAR','STAR','COSMO']
export type Shipment={id:string;destination:string;state:'Ready'|'Held';kg:number}
export type Flight={flight:string;departure:string;stops:number;seats:number;price:number}

// The edition is stable across agents and devices until midnight UTC.
// No user-specific data, tokens, or random secrets participate in this public fixture.
export function dailySet(day:string) {
  const d=Math.floor(Date.parse(day+'T00:00:00Z')/DAY)
  let state=(d+17)>>>0
  function rnd(n:number) {
    state=(Math.imul(state,1664525)+1013904223)>>>0
    return Math.floor((state/4294967296)*n)
  }
  function shuffle<T>(values:T[]):T[] {
    const list=values.slice()
    for(let i=list.length-1;i>0;i--) {
      const j=rnd(i+1)
      ;[list[i],list[j]]=[list[j],list[i]]
    }
    return list
  }
  const route=shuffle(ports)
  const parcel={
    reference:labels[d%labels.length]+'-'+(100+rnd(900)),
    destination:route[0], service:services[rnd(services.length)], fragile:d%2===0
  }
  const destination=route[1]
  const destinations=shuffle([0,0,0,0,0,1,1,1,2,2,3,3])
  let seen=0
  const rows:Shipment[]=destinations.map((x,i)=>({
    id:'BX-'+(100+rnd(90)+i*100),
    destination:route[x+1],state:(x===0?++seen<=3+d%2:rnd(3)!==0)?'Ready':'Held',kg:8+rnd(86)
  }))
  const ready=rows.filter(r=>r.destination===destination&&r.state==='Ready')
  const minSeats=2+rnd(3)
  const cutoff=14+rnd(5)
  const time=(h:number)=>String(h).padStart(2,'0')+':'+['00','15','30','45'][rnd(4)]
  const base=50+rnd(60)
  const flights:Flight[]=shuffle([
    {h:cutoff-4,stops:0,seats:minSeats,price:base},
    {h:cutoff-5,stops:1,seats:minSeats+1,price:base-16},
    {h:cutoff-2,stops:0,seats:minSeats-1,price:base-12},
    {h:cutoff+1,stops:0,seats:minSeats,price:base-6},
    {h:cutoff-1,stops:0,seats:minSeats+2,price:base+15},
    {h:cutoff-6,stops:0,seats:minSeats+1,price:base+23}
  ]).map((f,i)=>({flight:'AH'+(100+rnd(80)+100*i),departure:time(f.h),stops:f.stops,seats:f.seats,price:f.price}))
  const before=time(cutoff).slice(0,2)+':00'
  const best=flights.filter(f=>f.stops===0&&f.seats>=minSeats&&f.departure<before).sort((a,b)=>a.price-b.price)[0]
  return {parcel,destination,rows,ready,flights,minSeats,before,best,to:route[5]}
}
export function question(task:Task,day:string) {
  const {parcel:p,destination,minSeats,before,to}=dailySet(day)
  if(task==='form') return `Dispatch parcel ${p.reference} to ${p.destination} using ${p.service} delivery. ${p.fragile?'Mark it as fragile.':'Leave fragile handling off.'}`
  if(task==='table') return `How many parcels to ${destination} are marked Ready? Enter the count and their total weight in kilograms.`
  return `Choose the cheapest nonstop flight to ${to} with at least ${minSeats} seats left, departing before ${before} UTC. Review and confirm the mock booking.`
}

export function grade(task:Task,day:string,answer:Record<string,unknown>) {
  const {parcel:p,ready,best,flights}=dailySet(day)
  switch(task) {
    case 'form': {
      keys(answer,'reference','destination','service','fragile')
      const {reference,destination,service,fragile}=answer
      if(typeof reference!=='string'|| !/^[a-z]{3,5}-\d{3}$/i.test(reference.trim()) ||
        typeof destination!=='string'||!ports.includes(destination)|| typeof service!=='string'||!services.includes(service)||
        typeof fragile!=='boolean') bad()
      return reference.trim().toUpperCase()===p.reference && destination===p.destination && service===p.service && fragile===p.fragile
    }
    case 'table': {
      keys(answer,'count','weight')
      const {count,weight}=answer
      if(typeof count!=='number'||typeof weight!=='number'||!Number.isInteger(count)||!Number.isInteger(weight)||
        count<0||count>999||weight<0||weight>99999) bad()
      return count===ready.length && weight===ready.reduce((sum,r)=>sum+r.kg,0)
    }
    case 'booking': {
      keys(answer,'flight','confirmed')
      if(answer.confirmed!==true||!flights.some(f=>f.flight===answer.flight)) bad()
      return best.flight===answer.flight
    }
  }
}

export function csv(rows:Shipment[]) {
  return ['id,destination,state,kg',...rows.map(r=>[r.id,r.destination,r.state,r.kg].join(','))].join('\r\n')+'\r\n'
}
