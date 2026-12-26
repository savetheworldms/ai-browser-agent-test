import {correlate,publicationWindow} from './pulses'
import type {Publication} from './model'
import {assess} from './journeys'
import type {VisitEvent} from './model'
import { guideTags,HOUR, DAY, TTL, type Report, type Observation } from './model'

function utc(input:unknown) {
  if(typeof input!=='string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d{1,3})?)?Z$/.test(input)
    || !Number.isFinite(Date.parse(input))) throw Error('Invalid UTC')
  return Date.parse(input)
}
export function observation(date:string, exclusions:string):Observation|null {
  if(!date) return null
  const start=utc(date), end=start+14*DAY
  const raw:unknown=JSON.parse(exclusions || '[]')
  if(!Array.isArray(raw)) throw Error('Invalid exclusions')
  const ranges = raw.map(pair=>{
    if(!Array.isArray(pair)||pair.length!==2) throw Error()
    const a=utc(pair[0]),b=utc(pair[1])
    if(a>=b) throw Error()
    return [Math.max(a,start),Math.min(b,end)]
  }).filter(([a,b])=>a<b).sort((a,b)=>a[0]-b[0])
  const windows:Observation['windows']=[]
  for(const [a,b] of ranges) {
    const prev=windows.at(-1)
    if(prev && prev[1]>=a) prev[1]=Math.max(prev[1],b)
    else windows.push([a,b])
  }
  return {start,end,windows}
}
export async function summarize(db:D1Database, filters:{
  eventPage?:number;days:number; via:string; kind:string; channel:string; owner:boolean; local:boolean; date:string; exclusions:string
},at=Date.now()):Promise<Report> {
  const {days,via,kind,channel,owner,local,date,exclusions}=filters
  const from=at-days*DAY, hour=Math.floor(at/HOUR)*HOUR
  let obs:Observation|null=null,invalid=false
  try { obs=observation(date,exclusions) } catch { invalid=true }
  const base='started_at>=? AND started_at<=?'+(owner?'':" AND via!='owner'")+(via?' AND via=?':'')
  const params=[from,at,...(via?[via]:[])]
  const actions=base+' AND completed_at IS NOT NULL'+(kind?' AND action_class=?':'')+(channel?' AND channel=?':'')
  const actionParams=[...params,...[kind,channel].filter(Boolean)]
  const labels=['github',...guideTags]
  const slots=labels.map(()=>'(?)').join(',')
  const queries=[
    db.prepare(`SELECT count(*) started,count(completed_at) completed,count(first_verified_at) verified
      FROM runs WHERE ${base}`).bind(...params),
    db.prepare(`SELECT via,action_class,channel,count(*) n FROM runs WHERE ${actions}
      GROUP BY via,action_class,channel`).bind(...actionParams),
    db.prepare(`SELECT started_at,completed_at,via,referrer_group,action_class,channel,provider,evidence,
      substr(code,-4) suffix,first_verified_at FROM runs WHERE ${actions}
      ORDER BY completed_at DESC LIMIT 50`).bind(...actionParams),
    db.prepare(`SELECT hour_utc,request_class,sum(count) n,max(last_seen_at) last_seen_at FROM page_counts
      WHERE hour_utc>=? AND hour_utc<=? ${owner?'':"AND via!='owner'"} ${via?'AND via=?':''}
      GROUP BY hour_utc,request_class ORDER BY hour_utc DESC`).bind(Math.floor(from/HOUR)*HOUR,hour,...(via?[via]:[])),
    db.prepare(`SELECT count(*) sent,count(opened) opened,count(done) completed,count(checked) verified FROM
      (SELECT i.id, max(r.started_at) opened, max(r.completed_at) done, max(r.first_verified_at) checked
       FROM invitations i LEFT JOIN runs r ON r.invitation=i.id ${owner?'':"AND r.via!='owner'"}
       WHERE i.created_at>=? AND i.created_at<=? GROUP BY i.id)`).bind(from,at),
    db.prepare("SELECT provider,expires FROM directory WHERE expires>?").bind(at),
    db.prepare(`SELECT task,via,count(*) started,count(completed_at) finished,count(first_verified_at) verified,
      sum(CASE WHEN completed_at IS NOT NULL AND mistakes=0 THEN 1 ELSE 0 END) first_try,
      sum(CASE WHEN action_class='agent_verified' THEN 1 ELSE 0 END) agent,
      sum(CASE WHEN action_class='agent_hint' THEN 1 ELSE 0 END) hints FROM practice
      WHERE started_at>=? AND started_at<=? ${owner?'':"AND via!='owner'"} GROUP BY task,via`).bind(from,at),
    db.prepare(`SELECT resource,request_class,sum(count) n FROM practice_counts
      WHERE hour_utc>=? AND hour_utc<=? ${owner?'':"AND via!='owner'"} GROUP BY resource,request_class`)
      .bind(Math.floor(from/HOUR)*HOUR,hour),
    db.prepare(`WITH sources(via) AS (VALUES ${slots}),
      views AS (SELECT via,sum(count) n FROM page_counts
        WHERE hour_utc>=? AND hour_utc<=? GROUP BY via),
      actions AS (SELECT via,count(*) started,count(completed_at) finished,count(first_verified_at) verified,
        sum(CASE WHEN action_class='agent_verified' THEN 1 ELSE 0 END) agents
        FROM runs WHERE started_at>=? AND started_at<=? GROUP BY via)
      SELECT s.via,coalesce(v.n,0) requests,coalesce(a.started,0) started,coalesce(a.finished,0) finished,
        coalesce(a.verified,0) verified,coalesce(a.agents,0) agents
        FROM sources s LEFT JOIN views v ON s.via=v.via LEFT JOIN actions a ON s.via=a.via`)
      .bind(...labels,Math.floor(from/HOUR)*HOUR,hour,from,at)
  ]
  const eventPage=filters.eventPage??0
  // Include adjacent events when computing spikes at a 500-event report boundary.
  const pad=48,skip=eventPage?pad:0
  const window='at>=? AND at<=?'+(owner?'':" AND via!='owner'")
  // The first touch survives a page or date boundary. Only linked rows need a lookup.
  // Never mix owner and public activity, even for an identical tab token.
  queries.push(db.prepare(`WITH recent AS (
    SELECT rowid AS rid,* FROM visit_events WHERE ${window} ORDER BY at DESC,rowid DESC LIMIT ? OFFSET ?
  ) SELECT e.visit,e.at,e.via,e.ref,e.country,e.resource,e.action,e.kind,e.provider,e.service,e.evidence,e.channel,
    e.flags,e.first_input,e.span,e.network,e.client,e.navigation,e.campaign,e.loads,
    CASE WHEN e.action='page' AND e.campaign LIKE '%Публикация №%' AND e.via!='owner' THEN
      (SELECT i.at FROM visit_events i WHERE i.action='page' AND i.via=e.via AND i.resource=e.resource
        AND i.campaign<>'' AND i.campaign=e.campaign AND i.at>=? ORDER BY i.at LIMIT 1) END firstSeen,
    coalesce(f.via,e.via) entryVia,coalesce(f.ref,e.ref) entryRef,coalesce(f.at,e.at) entryAt,
    CASE WHEN f.id IS NULL THEN e.navigation ELSE f.navigation END entryNav,
    CASE WHEN f.id IS NULL THEN e.campaign ELSE f.campaign END entryCampaign,
    coalesce(f.resource,e.resource) landing
    FROM recent e LEFT JOIN visit_events f ON f.id=CASE WHEN e.visit!=e.id THEN
    (SELECT i.id FROM visit_events i WHERE i.visit=e.visit AND (i.via='owner')=(e.via='owner')
      AND i.at<=e.at AND i.at>=? ORDER BY i.at,i.rowid LIMIT 1) END ORDER BY e.at DESC,e.rid DESC`).bind(from,at,500+skip+pad,eventPage*500-skip,at-TTL,at-TTL),
    db.prepare(`SELECT kind,service,evidence,count(*) n,sum(action='page') pages,sum(action='file') files,
      sum(action='high_five') fives FROM visit_events WHERE ${window}
      GROUP BY kind,service,evidence ORDER BY n DESC`).bind(from,at))
  queries.push(db.prepare(`SELECT via,mask,count(*) n FROM benchmarks WHERE started>=? AND started<=? ${owner?'':"AND via!='owner'"} GROUP BY via,mask`).bind(from,at))
  queries.push(db.prepare('SELECT at,via,path,post,change,tagged FROM publications WHERE at>=? AND at<=? ORDER BY at DESC LIMIT 500')
    .bind(Math.max(at-TTL,from-publicationWindow),at))
  if(!local && obs && at>=obs.start) {
    const {start,end,windows}=obs
    queries.push(db.prepare(`SELECT via,count(*) n FROM runs
      WHERE completed_at>=? AND completed_at<? AND completed_at<=? AND started_at>=?
      AND action_class='agent_verified' AND via!='owner'
      ${windows.map(()=>'AND (started_at<? OR started_at>=?) AND (completed_at<? OR completed_at>=?)').join(' ')}
      GROUP BY via`).bind(start,end,at,start,...windows.flatMap(([a,b])=>[a,b,a,b])))
  }
  const [funnel,breakdown,feed,pages,invites,directory,groups,traffic,articleLinks,events,count,bench,logs,goal]=await db.batch<Record<string,unknown>>(queries)
  // Never send the random browser identifiers back in the report.
  const numbers=new Map<string,number>()
  const numbered=events.results.reverse().map(row=>{
    const key=(row.via==='owner'?'owner/':'public/')+row.visit
    if(!numbers.has(key)) numbers.set(key,numbers.size+1)
    return {...row,visit:numbers.get(key)!} as VisitEvent
  })
  const end=numbered.length-skip
  const rows=end>0?numbered.slice(Math.max(0,end-500),end):[]
  // Re-evaluate historical evidence without changing stored events or credited results.
  const grouped=new Map<number,VisitEvent[]>()
  for(const row of rows as VisitEvent[]) {
    if(!grouped.has(row.visit)) grouped.set(row.visit,[])
    grouped.get(row.visit)!.push(row)
  }
  const assessments=Object.fromEntries(Array.from(grouped,([visit,items])=>[visit,assess(items)]))
  const publications=logs.results as Publication[]
  correlate(numbered,publications,assessments)
  return {local,at,from,hour,assessments,publications,observation:obs,invalid,
    excluded:obs?.windows.reduce((sum,[a,b])=>sum+Math.max(0,Math.min(b,at)-a),0)??0,
    directory:local?null:directory.results.find(d=>d.provider==='anthropic')?.expires??null,
    directories:local?[]:directory.results,events:rows,eventPage,eventCount:count.results.reduce((n,r)=>n+Number(r.n),0),evidenceCounts:count.results,
    benchmark:bench.results,practice:{groups:groups.results,traffic:traffic.results},articleLinks:articleLinks.results,
    funnel:funnel.results[0], breakdown:breakdown.results, feed:feed.results, pages:pages.results,
    invites:invites.results[0],goal:goal?.results??[]} as Report
}

export async function cleanup(db:D1Database, now=Date.now()) {
  const cutoff=now-TTL
  await db.batch([
    db.prepare('DELETE FROM runs WHERE completed_at<=? OR (completed_at IS NULL AND started_at<=?)').bind(cutoff,cutoff),
    db.prepare('DELETE FROM invitations WHERE created_at<=?').bind(cutoff),
    db.prepare('DELETE FROM page_counts WHERE hour_utc<=?').bind(cutoff),
    db.prepare('DELETE FROM benchmarks WHERE finished<=? OR (finished IS NULL AND started<=?)').bind(cutoff,cutoff),
    db.prepare('DELETE FROM visit_events WHERE at<=?').bind(cutoff),
    db.prepare('DELETE FROM publications WHERE at<=?').bind(cutoff),
    db.prepare('DELETE FROM signature_receipts WHERE expires<=?').bind(now),
    db.prepare('DELETE FROM directory WHERE expires<=?').bind(now),
    db.prepare('DELETE FROM practice WHERE completed_at<=? OR (completed_at IS NULL AND started_at<=?)').bind(cutoff,cutoff),
    db.prepare('DELETE FROM practice_counts WHERE hour_utc<=?').bind(cutoff)
  ])
}
