import {DAY} from './model'
import {edition} from './missions'
import {skills} from './bench-model'

type Bucket=number|null
type Snapshot={
  start:string;end:string;days:{date:string;events:Bucket;highFives:Bucket}[]
  confirmedRequests:{service:string;type:string;events:number}[]
  highFives:Bucket;verifiedAgentHighFives:Bucket;webMcpHighFives:Bucket;benchmarks:Bucket
  difficulty:{skill:string;missedPercent:number}[]
}
// Publish only completed days. Suppress small cells and round counts down to groups of five.
const group=(n:number):Bucket=>n>=5?Math.floor(n/5)*5:null
export async function statistics(db:D1Database,now:number):Promise<Snapshot> {
  const end=Math.floor(now/DAY)*DAY,start=end-7*DAY
  const cached=await db.prepare('SELECT snapshot FROM observatory WHERE slot=1 AND day=?').bind(end).first<{snapshot:string}>()
  if(cached) return JSON.parse(cached.snapshot)
  const [daily,providers,fives,scores]=await db.batch<{day:number;n:number;fives:number;verified:number;tools:number;service:string;kind:string;mask:number}>([
    db.prepare(`SELECT CAST(at/86400000 AS INTEGER)*86400000 day,count(*) n,sum(action='high_five') fives
      FROM visit_events WHERE at>=? AND at<? AND via!='owner' GROUP BY day`).bind(start,end),
    db.prepare(`SELECT service,kind,count(*) n FROM visit_events WHERE at>=? AND at<? AND via!='owner'
      AND (kind='agent_verified' OR (kind IN ('crawler','fetcher') AND evidence='verified_ip'))
      GROUP BY service,kind HAVING count(*)>=5 ORDER BY n DESC,service`).bind(start,end),
    db.prepare(`SELECT count(*) n,sum(action_class='agent_verified') verified,sum(channel='webmcp') tools FROM runs
      WHERE completed_at>=? AND completed_at<? AND via!='owner'`).bind(start,end),
    db.prepare(`SELECT mask,count(*) n FROM benchmarks WHERE finished>=? AND finished<? AND via!='owner' GROUP BY mask`).bind(start,end)
  ])
  const total=scores.results.reduce((n,r)=>n+r.n,0)
  const summary=fives.results[0]
  const snapshot:Snapshot={
    start:edition(start),end:edition(end-DAY),
    days:Array.from({length:7},(_,i)=>{
      const day=start+i*DAY,r=daily.results.find(v=>v.day===day)
      return {date:edition(day),events:group(r?.n??0),highFives:group(r?.fives??0)}
    }),
    confirmedRequests:providers.results.map(r=>({service:r.service,type:r.kind,events:group(r.n)!})),
    highFives:group(summary.n),verifiedAgentHighFives:group(summary.verified),webMcpHighFives:group(summary.tools),
    benchmarks:group(total),
    difficulty:total<10?[]:skills.map((skill,i)=>{
      const misses=scores.results.reduce((n,r)=>n+(r.mask&(1<<i)?0:r.n),0)
      return {skill,missedPercent:Math.round(10*misses/total)*10}
    }).sort((a,b)=>b.missedPercent-a.missedPercent)
  }
  await db.prepare('INSERT OR REPLACE INTO observatory VALUES(1,?,?)').bind(end,JSON.stringify(snapshot)).run()
  return snapshot
}
