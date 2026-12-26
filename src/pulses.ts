import type {Publication,VisitEvent,Report,Entry} from './model'

export const publicationWindow=60000
export type Burst={start:number;count:number;span:number;countries:string[];networks:string[]}
export type AfterPost=Publication&{count:number;delay:number}
type Point=Pick<VisitEvent,'at'|'visit'|'action'|'country'|'network'|'resource'|'via'|'campaign'|'firstSeen'>
const key=(path:string,via:Entry,post:number)=>JSON.stringify([path,via,post])
const numberOf=(r:Point)=>Number(r.campaign?.match(/Публикация №(\d+)$/)?.[1]??0)
const unique=(values:(string|null)[])=>Array.from(new Set(values.filter((x):x is string=>!!x&&x!=='Другая сеть')))
function group<T>(map:Map<string,T[]>,id:string,item:T) {
  if(!map.has(id))map.set(id,[])
  map.get(id)!.push(item)
}

// Work with bounded, ordered page requests, never with IPs. Different tabs count as
// observations, not necessarily different people. Never upgrade proof of identity.
export function correlate(events:Point[],posts:Publication[],result:Report['assessments']) {
  const links=new Map<string,Point[]>(),announcements=new Map<string,Publication[]>()
  for(const p of posts) group(announcements,key(p.path,p.tagged?p.via:'unmarked',p.post),p)
  for(const e of events) {
    if(e.action!=='page'||e.via==='owner')continue
    group(links,key(e.resource,e.via,numberOf(e)),e)
  }
  for(const [id,pages] of links) {
    const first=pages[0],post=numberOf(first)
    const releases=announcements.get(id)??[]
    // A first sighting is a fallback for new numbered links, not a publication date.
    if(!releases.length&&post&&first.firstSeen!=null) {
      releases.push({at:first.firstSeen,path:first.resource,via:first.via,post,tagged:1,change:'observed'})
    }
    const windows=new Map<string,Point[]>()
    const matched=new Map<string,Publication>()
    releases.sort((a,b)=>a.at-b.at)
    let index=-1
    for(const e of pages) {
      while(index+1<releases.length&&releases[index+1].at<=e.at) index++
      if(index<0||e.at-releases[index].at>publicationWindow) continue
      const p=releases[index],k=String(p.at)
      matched.set(k,p)
      group(windows,k,e)
    }
    for(const [k,rows] of windows) {
      const count=new Set(rows.map(r=>r.visit)).size
      const release=matched.get(k)!
      for(const row of rows) {
        const a=result[row.visit]
        if(a&&!a.after) a.after={...release,delay:row.at-release.at,count}
      }
    }
    // Disjoint windows anchored at the first page. Reject long chains of slow traffic.
    for(let i=0;i<pages.length;) {
      let j=i+1
      while(j<pages.length&&pages[j].at-pages[i].at<=500) j++
      if(j-i<2) {i++;continue}
      const rows=pages.slice(i,j)
      const visits=new Set(rows.map(r=>r.visit))
      if(visits.size<3&&(visits.size!==2||rows.at(-1)!.at-rows[0].at>50)) {i++;continue}
      const burst:Burst={start:rows[0].at,count:visits.size,span:rows.at(-1)!.at-rows[0].at,
        countries:unique(rows.map(r=>r.country)),networks:unique(rows.map(r=>r.network))}
      for(const v of visits) {
        const a=result[v]
        if(a&&!a.burst) a.burst=burst
      }
      i=j
    }
  }
  for(const a of Object.values(result)) {
    if(a.profile!=='http')continue
    if(a.burst) {a.profile='burst';a.reason='rapid_group'}
    else if(a.after&&a.after.count>=3) {
      a.profile='post_wave'
      a.reason=a.after.change==='observed'?'new_link':a.after.tagged?'tagged_wave':'timing_only'
    }
  }
}
