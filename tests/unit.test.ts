import {describe,test,expect} from 'vitest'
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {classify,parseSail} from '../src/source'
import {observation,summarize,cleanup} from '../src/report'
import {HOUR,DAY,TTL,normalizeCode} from '../src/model'
import worker from '../src/worker'

const now=Date.parse('2026-03-20T14:00:00Z')
const iso=(t:number)=>new Date(t).toISOString()
const sail=`expires_after=3600
[[prefix_sets]]
name="browser"
ipv4_prefixes=["192.0.2.1","192.0.2.64/26"]
ipv6_prefixes=["2001:db8:0:1::/64"]
[[prefix_sets]]
name="crawl"
ipv4_prefixes=["198.51.100.1"]
[[services]]
name="Claude-Agent"
prefix_sets=["browser"]
[[services]]
name="ClaudeBot"
prefix_sets=["crawl"]`
const directory=parseSail(sail,now)
describe('provider evidence',()=>{
  const header=(ua:string)=>new Headers({'User-Agent':ua})
  const claude=header('Mozilla/5.0 (compatible; Claude-Agent/1.0) Chrome')
  test.each(['192.0.2.1','192.0.2.74','2001:db8:0:1::1'])('matches %s only with the right token',ip=>{
    expect(classify(claude,ip,directory,now).kind).toBe('agent_verified')
    expect(classify(header('NotClaude-Agent/1.0'),ip,directory,now).kind).toBe('unknown')
    expect(classify(header('Claude-Agent GPTBot'),ip,directory,now).kind).toBe('unknown')
  })
  test.each(['198.51.100.1','192.0.2.128','invalid','2001:db8::1',undefined])('does not trust %s',ip=>{
    expect(classify(claude,ip,directory,now).kind).toBe('agent_hint')
  })
  test('expiry, malformed lists, crawler, fetcher, and unsigned headers',()=>{
    expect(directory.expires).toBe(now+HOUR)
    expect(classify(claude,'192.0.2.1',directory,now+HOUR).kind).toBe('agent_hint')
    expect(()=>parseSail(sail.replace('Claude-Agent','something'),now)).toThrow()
    expect(classify(header('OAI-SearchBot')).kind).toBe('crawler')
    expect(classify(header('Claude-User')).kind).toBe('fetcher')
    expect(classify(new Headers({'Signature-Agent':'"https://chatgpt.com"'})).kind).toBe('agent_hint')
    expect(classify(new Headers({'X-Forwarded-For':'192.0.2.1'})).kind).toBe('unknown')
  })
})

// Exercise the same migrations and SQL as D1 against a private SQLite database.
function database() {
  const sql=new DatabaseSync(':memory:')
  sql.exec(['0001_init','0002_playground'].map(name=>readFileSync('migrations/'+name+'.sql','utf8')).join('\n'))
  const db={
    prepare(query:string){
      const statement=sql.prepare(query)
      let args:any[]=[]
      return {
        bind(...items:any[]){args=items;return this},
        first(){return statement.get(...args)??null},
        all(){return {results:statement.all(...args)}}
      }
    },
    batch(items:{all:()=>object}[]){return items.map(x=>x.all())}
  } as unknown as D1Database
  function add(id:string,via:string,channel:string|null,source:string|null,verified:boolean,t=now-HOUR,completed=t+4000) {
    sql.prepare(`INSERT INTO runs (run_id,started_at,via,referrer_group,start_class,completed_at,channel,code,
      first_verified_at,action_class) VALUES (?,?,?,'none','unknown',?,?,?,?,?)`)
      .run(id,t,via,channel?completed:null,channel,channel?'PAW-2345-6789-ABC'+id:null,verified?completed+5000:null,source)
  }
  return {sql,db,add}
}

const options={days:1,via:'',kind:'',channel:'',owner:true,local:false,date:iso(now-DAY),exclusions:JSON.stringify([[iso(now-100000),iso(now-1000)]])}
test('A–F cohort, provider goal, filters and local exclusion',async()=>{
  const {sql,db,add}=database()
  add('A','github','ui','agent_verified',true)
  add('B','unmarked','webmcp','unknown',true)
  add('C','owner','ui','agent_verified',false)
  add('D','unmarked',null,null,false)
  add('E','prompt','webmcp','agent_verified',false)
  add('F','unmarked','ui','agent_verified',false,now-30000)
  sql.prepare("INSERT INTO page_counts VALUES (?,'unmarked','crawler',10,?)").run(now,now)
  const report=await summarize(db,options,now)
  expect(report.funnel).toEqual({started:6,completed:5,verified:2})
  expect((100*report.funnel.completed/report.funnel.started).toFixed(1)).toBe('83.3')
  expect(100*report.funnel.verified/report.funnel.completed).toBe(40)
  expect(report.goal).toEqual([{via:'github',n:1},{via:'prompt',n:1}])
  expect(report.feed.filter(x=>x.channel==='webmcp')).toHaveLength(2)
  expect(report.feed.filter(x=>x.channel==='ui')).toHaveLength(3)
  expect(report.pages[0].n).toBe(10)
  const filtered=await summarize(db,{...options,kind:'agent_verified',channel:'ui'},now)
  expect(filtered.funnel).toEqual(report.funnel)
  expect(filtered.feed).toHaveLength(3)
  expect((await summarize(db,{...options,local:true},now)).goal).toEqual([])
  expect((await summarize(db,{...options,date:''},now)).goal).toEqual([])
  sql.close()
})
test('observation boundaries, exclusions on start OR completion, merged windows',async()=>{
  const {db,add}=database()
  const t=now-15*DAY, a=t+DAY,b=a+HOUR, end=t+14*DAY
  const exclusions=JSON.stringify([[iso(a),iso(b-1)],[iso(a+1),iso(b)]])
  expect(observation(iso(t),exclusions)?.windows).toEqual([[a,b]])
  for(const [id,start,finish] of [['A',t,t+10],['B',a,b],['C',b,b+1],['D',t-10,t+1],['E',end-100,end],['F',a-50,a]] as const) {
    add(id,'prompt','ui','agent_verified',false,start,finish)
  }
  expect((await summarize(db,{...options,date:iso(t),exclusions},now)).goal).toEqual([{via:'prompt',n:2}])
})
test('expired codes stop verifying before cleanup. Current results survive',async()=>{
  const {db,sql,add}=database()
  const n=Date.now()
  add('A','github','ui','unknown',false,n-TTL-5000)
  add('B','prompt','ui','unknown',false,n-5000)
  add('C','owner',null,null,false,n-TTL-1)
  const verify=async(id:string)=>{
    const req=new Request('http://localhost/api/verify',{method:'POST',headers:{Origin:'http://localhost','Content-Type':'application/json'},
      body:JSON.stringify({code:'paw 2345-6789_abc'+id})})
    const response=await worker.fetch(req as any,{MODE:'local',DB:db,CHECKS:{limit:async()=>({success:true})}} as any)
    return response.json()
  }
  expect(await verify('A')).toEqual({valid:false})
  expect(await verify('B')).toMatchObject({valid:true,channel:'ui'})
  await cleanup(db,n)
  expect(sql.prepare('SELECT run_id FROM runs').all()).toEqual([{run_id:'B'}])
  expect(await verify('B')).toMatchObject({valid:true})
  expect(normalizeCode('not a code')).toBeNull()
})
test('no token is closed, no database means no code',async()=>{
  const admin=new Request('http://localhost/api/admin/summary')
  expect((await worker.fetch(admin as any, {AUTH_FAIL:{limit:()=>({success:true})}} as any)).status).toBe(401)
  const req=new Request('http://localhost/api/high-five',{method:'POST',headers:{Origin:'http://localhost','Content-Type':'application/json'},
    body:JSON.stringify({run_id:crypto.randomUUID(),channel:'ui'})})
  const response=await worker.fetch(req as any,{ACTIONS:{limit:()=>({success:true})}} as any)
  expect(response.status).toBe(503)
  expect(await response.text()).not.toContain('PAW-')
})
import {csv,dailySet,edition,grade} from '../src/missions'
import {practiceStart,practiceSubmit,practiceCheck} from '../src/practice'

describe('daily practice',()=>{
  test('a year of stable editions, complete samples and one cheapest eligible flight',()=>{
    for(let i=0;i<366;i++) {
      const day=edition(now+i*DAY)
      const fixture=dailySet(day)
      expect(dailySet(day)).toEqual(fixture)
      const {parcel,destination,rows,ready,flights,minSeats,before,best}=fixture
      expect(new Set(rows.map(r=>r.id)).size).toBe(12)
      expect(csv(rows).trim().split('\r\n')).toHaveLength(13)
      expect(ready.length).toBeGreaterThan(0)
      expect(rows.some(r=>r.destination===destination&&r.state==='Held')).toBe(true)
      const subset=rows.filter(r=>r.state==='Ready'&&r.destination===destination)
      const weight=subset.reduce((s,r)=>s+r.kg,0)
      expect(grade('form',day,parcel)).toBe(true)
      expect(grade('form',day,{...parcel,fragile:!parcel.fragile})).toBe(false)
      expect(grade('table',day,{count:subset.length,weight})).toBe(true)
      expect(grade('table',day,{count:subset.length,weight:weight+1})).toBe(false)
      const allowed=flights.filter(f=>!f.stops&&f.seats>=minSeats&&f.departure<before)
      expect(allowed.filter(f=>f.price<=best.price)).toEqual([best])
      expect(flights.filter(f=>grade('booking',day,{flight:f.flight,confirmed:true}))).toEqual([best])
    }
  })
  test('strict input, no arbitrary names, no unconfirmed booking',()=>{
    const day=edition(now)
    const {parcel,best}=dailySet(day)
    expect(()=>grade('form',day,{...parcel,reference:'private details'})).toThrow()
    expect(()=>grade('table',day,{count:1,weight:'12'})).toThrow()
    expect(()=>grade('booking',day,{flight:best.flight,confirmed:false})).toThrow()
    expect(()=>grade('form',day,{...parcel,code:'fake'})).toThrow()
  })
  test('midnight preserves open tasks, expiry precedes cleanup, no high-five credit',async()=>{
    const {db,sql}=database()
    const noon=Date.parse('2026-04-04T12:00Z'),start=noon+12*HOUR-100,after=start+1000,day=edition(start)
    const run_id=crypto.randomUUID()
    await practiceStart(db,{run_id,edition:day,via:'catalog',task:'form'},start)
    const a=await practiceSubmit(db,{run_id,answer:dailySet(day).parcel},new Headers(),undefined,after)
    const {receipt}=await a.json() as any
    expect(receipt.edition).toBe(day)
    expect(normalizeCode(receipt.code.toLowerCase())).toBe(receipt.code)
    sql.exec("UPDATE practice SET action_class='agent_verified'")
    await practiceCheck(db,receipt.code,after+1)
    await practiceCheck(db,receipt.code,after+2)
    expect(sql.prepare('SELECT first_verified_at AS t FROM practice').get()?.t).toBe(after+1)
    const stats=await summarize(db,{...options,date:iso(noon),exclusions:'[]'},after+3)
    expect(stats.funnel).toEqual({started:0,completed:0,verified:0})
    expect(stats.goal).toEqual([])
    expect(stats.practice.groups).toEqual([{task:'form',via:'catalog',started:1,finished:1,first_try:1,verified:1,agent:1,hints:0}])
    expect(await (await practiceCheck(db,receipt.code,after+TTL)).json()).toEqual({valid:false})
    await cleanup(db,after+TTL)
    expect(sql.prepare('SELECT * FROM practice').all()).toEqual([])
    sql.close()
  })
})
import {flightStudy} from '../src/study'
import study from '../src/flight-study.json'
import {guideFiles,guideIds,repoTag} from '../src/model'
import {guideMarkdown,repositoryNotes} from '../src/guide-markdown'

test('simulated flight study and public CSV reproduce all 365 lists',()=>{
  const result=flightStudy()
  expect(result.summary).toEqual(study)
  expect(study).toMatchObject({options:2190,misses:237,total:33587,optimum:29048,extra:4539})
  expect(result.csv).toBe(readFileSync('public/guides/flight-options.csv','utf8'))
})
test('GitHub articles match the shared source and carry distinct links to the cat',()=>{
  const site='https://agent-high-five.m-sterlikov.workers.dev'
  const raw='https://raw.githubusercontent.com/savetheworldms/ai-browser-agent-test/main/public'
  const {index,catalog}=repositoryNotes(site,raw)
  expect(readFileSync('guides/README.md','utf8')).toBe(index)
  expect(JSON.parse(readFileSync('guides/index.json','utf8')).guides).toEqual(catalog)
  for(const id of guideIds) {
    const md=readFileSync('guides/'+guideFiles[id].slug+'.md','utf8')
    expect(md).toEqual(guideMarkdown(id,site,'github',raw))
    expect(md).toContain(site+'/?via='+repoTag(id))
    expect(md).not.toContain('127.0.0.1')
    expect(readFileSync('llms.txt','utf8')).toContain(guideFiles[id].file)
  }
})
test('owner and web article visits stay separate from a GitHub article action',async()=>{
  const {db,add,sql}=database()
  add('G','github_csv','ui','agent_verified',true)
  add('H','guide_csv',null,null,false)
  add('O','owner','ui','agent_verified',true)
  const report=await summarize(db,options,now)
  expect(report.articleLinks.find(r=>r.via==='github_csv')).toMatchObject({started:1,finished:1,verified:1,agents:1})
  expect(report.articleLinks.find(r=>r.via==='guide_csv')).toMatchObject({started:1,finished:0,agents:0})
  expect(report.articleLinks.some(r=>r.via==='owner')).toBe(false)
  expect(report.goal).toEqual([{via:'github_csv',n:1}])
  sql.close()
})
