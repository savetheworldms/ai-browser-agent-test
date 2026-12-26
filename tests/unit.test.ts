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
  sql.exec(readFileSync('migrations/0001_init.sql','utf8'))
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
