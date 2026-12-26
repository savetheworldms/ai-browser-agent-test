import {DAY,flags,type Overview} from './model'
import {bad} from './http'

// Only site-wide counts. Never serialize a private report, a visit or a dynamic label.
const periods=[1,7,14,30]
const step=5*60*1000
export async function overview(db:D1Database,q:URLSearchParams,now:number) {
  const days=Number(q.get('days')??7)
  if(!periods.includes(days)||[...q.keys()].some(k=>k!=='days')||q.getAll('days').length>1) bad()
  // Slot 1 is reserved for the seven completed UTC days at /observatory.
  const slot=2+periods.indexOf(days),bucket=Math.floor(now/step)*step
  const hit=await db.prepare('SELECT snapshot FROM observatory WHERE slot=? AND day=?').bind(slot,bucket)
    .first<{snapshot:string}>()
  if(hit) return JSON.parse(hit.snapshot) as Overview
  const snapshot=await totals(db,days,now)
  await db.prepare('INSERT OR REPLACE INTO observatory VALUES(?,?,?)').bind(slot,bucket,JSON.stringify(snapshot)).run()
  return snapshot
}
async function totals(db:D1Database,days:number,at:number):Promise<Overview> {
  const from=at-days*DAY
  // Match journeys.infer across the entire window, independent of owner report pagination.
  const [traffic,actions,lab,bench]=await db.batch<Record<string,number>>([
    db.prepare(`WITH visits AS (
      SELECT count(*) events,
        CASE
          WHEN max(kind='agent_verified') THEN 'agent_verified'
          WHEN max(evidence='conflict')
            OR count(DISTINCT CASE WHEN kind IN ('crawler','fetcher','agent_hint') THEN kind END)>1
            OR count(DISTINCT CASE WHEN kind IN ('crawler','fetcher','agent_hint') THEN nullif(service,'') END)>1 THEN 'unknown'
          WHEN max(kind='crawler') THEN 'crawler'
          WHEN max(kind='fetcher') THEN 'fetcher'
          WHEN max(kind='agent_hint' OR flags & ${flags.invoked} OR channel='webmcp') THEN 'agent_hint'
          WHEN max(flags & ${flags.webdriver} OR (kind='automation_likely' AND evidence!='prefetch')) THEN 'automation'
          WHEN max(flags & ${flags.js} AND flags & ${flags.spaced} AND flags & ${flags.pointer|flags.keyboard}
            AND flags & ${flags.scroll} AND span-first_input>=2500) THEN 'human'
          WHEN min(evidence='prefetch') THEN 'automation'
          ELSE 'unknown' END category
      FROM visit_events WHERE at>=? AND at<? AND via!='owner' GROUP BY visit
    ) SELECT count(*) visits,total(events) events,
        total(category='agent_verified') agents,total(category='agent_hint') possible,
        total(category='crawler') crawlers,total(category='fetcher') fetchers,
        total(category='human') humans,total(category='automation') automation,total(category='unknown') unknown
      FROM visits`).bind(from,at),
    db.prepare(`SELECT count(*) starts,count(completed_at) fives,count(first_verified_at) checked,
        total(action_class='agent_verified' AND completed_at IS NOT NULL) confirmed
      FROM runs WHERE started_at>=? AND started_at<? AND via!='owner'`).bind(from,at),
    db.prepare(`SELECT count(completed_at) solved FROM practice
      WHERE started_at>=? AND started_at<? AND via!='owner'`).bind(from,at),
    db.prepare(`SELECT count(finished) scored FROM benchmarks
      WHERE started>=? AND started<? AND via!='owner'`).bind(from,at)
  ])
  const {visits,events,agents,possible,crawlers,fetchers,humans,automation,unknown}=traffic.results[0]
  const {starts,fives,checked,confirmed}=actions.results[0]
  return {at,days,visits,events,agents,possible,crawlers,fetchers,humans,automation,unknown,
    starts,fives,checked,confirmed,solved:lab.results[0].solved,scored:bench.results[0].scored}
}
