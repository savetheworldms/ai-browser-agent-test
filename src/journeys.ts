import {flags,type Kind,type VisitEvent} from './model'

// A visit label is an interpretation, never authority to credit an action.
export function infer(rows:VisitEvent[]):{kind:Kind;reason:string} {
  const has=(mask:number)=>rows.some(r=>r.flags&mask)
  const best=rows.find(r=>r.kind==='agent_verified')
  if(best) return {kind:best.kind,reason:best.evidence}
  const known=rows.filter(r=>['crawler','fetcher','agent_hint'].includes(r.kind))
  if(rows.some(r=>r.evidence==='conflict')||new Set(known.map(r=>r.kind)).size>1)
    return {kind:'unknown',reason:'conflict'}
  const signal=known.find(r=>r.evidence==='verified_ip'||r.evidence==='signed_host')??known[0]
  if(signal) return {kind:signal.kind,reason:signal.evidence}
  if(has(flags.invoked)||rows.some(r=>r.channel==='webmcp')) return {kind:'agent_hint',reason:'tool'}
  if(has(flags.webdriver)) return {kind:'automation_likely',reason:'webdriver'}
  if(rows.some(r=>r.kind==='automation_likely')) return {kind:'automation_likely',reason:'automation_ua'}
  if(rows.some(r=>r.flags&flags.js&&r.flags&flags.spaced&&r.flags&(flags.pointer|flags.keyboard)&&
    r.flags&flags.scroll&&r.first_input!==null&&r.span-r.first_input>=2500))
    return {kind:'human_likely',reason:'input'}
  return {kind:'unknown',reason:'none'}
}
export function journeys(events:VisitEvent[]) {
  const visits=new Map<number,VisitEvent[]>()
  for(const row of events) {
    if(!visits.has(row.visit)) visits.set(row.visit,[])
    visits.get(row.visit)!.push(row)
  }
  return Array.from(visits.values(),rows=>({rows,first:rows[0],last:rows.at(-1)!,...infer(rows)}))
    .sort((a,b)=>b.last.at-a.last.at)
}
