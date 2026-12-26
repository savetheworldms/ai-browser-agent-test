import type {AfterPost,Burst} from './pulses'
import {flags,type Kind,type VisitEvent} from './model'

// A visit label is an interpretation, never authority to credit an action.
export function infer(rows:VisitEvent[]):{kind:Kind;reason:string} {
  const has=(mask:number)=>rows.some(r=>r.flags&mask)
  const best=rows.find(r=>r.kind==='agent_verified')
  if(best) return {kind:best.kind,reason:best.evidence}
  const known=rows.filter(r=>['crawler','fetcher','agent_hint'].includes(r.kind))
  if(rows.some(r=>r.evidence==='conflict')||new Set(known.map(r=>r.kind)).size>1||
    new Set(known.map(r=>r.service).filter(Boolean)).size>1)
    return {kind:'unknown',reason:'conflict'}
  const signal=known.find(r=>r.evidence==='verified_ip'||r.evidence==='signed_host')??known[0]
  if(signal) return {kind:signal.kind,reason:signal.evidence}
  if(has(flags.invoked)||rows.some(r=>r.channel==='webmcp')) return {kind:'agent_hint',reason:'tool'}
  if(has(flags.webdriver)) return {kind:'automation_likely',reason:'webdriver'}
  const auto=rows.find(r=>r.kind==='automation_likely'&&r.evidence!=='prefetch')
  if(auto) return {kind:'automation_likely',reason:auto.evidence}
  if(rows.some(r=>r.flags&flags.js&&r.flags&flags.spaced&&r.flags&(flags.pointer|flags.keyboard)&&
    r.flags&flags.scroll&&r.first_input!==null&&r.span-r.first_input>=2500))
    return {kind:'human_likely',reason:'input'}
  if(rows.every(r=>r.evidence==='prefetch')) return {kind:'automation_likely',reason:'prefetch'}
  return {kind:'unknown',reason:'none'}
}
export const profiles={
  agent_verified:'Агент подтверждён',agent_hint:'Возможный агент',automation_likely:'Автоматизация',
  crawler_verified:'Краулер подтверждён',crawler:'Возможный краулер',fetcher:'Загрузчик',preview:'Превью / предзагрузка',
  human_likely:'Вероятно человек',interactive:'Взаимодействие',passive:'Браузер без ввода',discovery:'Служебный файл',
  burst:'HTTP · синхронные запросы',post_wave:'HTTP · всплеск по ссылке',assets:'Ресурсы без сигнала JS',
  http:'Только HTTP',conflict:'Противоречие'
}
export type Profile=keyof typeof profiles
export type Assessment={
  burst?:Burst;after?:AfterPost;loads:number|null
  profile:Profile;confidence:'high'|'medium'|'low';reason:string;kind:Kind
  candidate:'confirmed'|'possible'|'automation'|''
  bits:number;elapsed:number;firstInput:number|null;completion:number|null;dataReads:number;pages:number
}
const files=/^\/(?:robots\.txt|sitemap\.xml|llms\.txt|openapi\.json|playground\/tasks\.json|guides\/(?:index\.json|feed\.xml))$/
const tasks=['practice_pass','practice_miss','bench_score','bench_tool','high_five','verified','invalid','invite']
export function assess(rows:VisitEvent[]):Assessment {
  const {kind,reason}=infer(rows)
  let profile:Profile,why=reason
  const bits=rows.reduce((mask,r)=>mask|r.flags,0)
  const loads=rows.reduce<number|null>((mask,r)=>r.loads==null?mask:(mask??0)|r.loads,null)
  const act=rows.some(r=>tasks.includes(r.action)||['practice_start','bench_start'].includes(r.action))
  const dataReads=rows.filter(r=>r.action==='file'&&(/\.(csv|json|xml|md|txt)$/.test(r.resource)||r.resource.startsWith('/api/v1/'))).length
  if(reason==='conflict') profile='conflict'
  else if(reason==='preview_ua'||reason==='prefetch') profile='preview'
  else if(kind==='crawler'&&reason==='verified_ip') profile='crawler_verified'
  else if(kind!=='unknown') profile=kind
  else if(act||bits&(flags.pointer|flags.keyboard|flags.scroll|flags.edit)) {
    profile='interactive';why=act?'task_activity':'brief_input'
  } else if(bits&flags.js) {
    profile='passive';why=bits&flags.visible?'visible':'js_only'
  } else if(loads) {
    profile='assets';why='asset_fetch'
  } else if(rows.every(r=>r.action==='file'&&files.test(r.resource))) {
    profile='discovery';why='metadata'
  } else {profile='http';why=dataReads?'file_only':'http_only'}
  const high=profile==='agent_verified'||reason==='verified_ip'
  const medium=profile==='human_likely'||reason==='webdriver'||reason==='automation_ua'||reason==='tool'||reason==='signed_host'
  // Strong automation by itself can be a scripted integration or a smoke test.
  const candidate=profile==='agent_verified'?'confirmed':profile==='agent_hint'?'possible':
    profile==='automation_likely'&&act?'automation':''
  const first=rows[0].at
  let firstInput:number|null=null,elapsed=0,completion:number|null=null
  for(const r of rows) {
    elapsed=Math.max(elapsed,r.at-first+r.span)
    if(r.first_input!=null) firstInput=Math.min(firstInput??Infinity,r.at-first+r.first_input)
    if(completion===null&&['high_five','practice_pass','bench_score'].includes(r.action)) completion=r.at-first
  }
  return {profile,loads,confidence:high?'high':medium?'medium':'low',reason:why,kind,candidate,bits,elapsed,firstInput,
    completion,dataReads,pages:rows.filter(r=>r.action==='page').length}
}
export function journeys(events:VisitEvent[],calculated?:Record<number,Assessment>) {
  const visits=new Map<number,VisitEvent[]>()
  for(const row of events) {
    if(!visits.has(row.visit)) visits.set(row.visit,[])
    visits.get(row.visit)!.push(row)
  }
  return Array.from(visits.values(),rows=>({rows,first:rows[0],last:rows.at(-1)!,...calculated?.[rows[0].visit]??assess(rows)}))
    .sort((a,b)=>b.last.at-a.last.at)
}
