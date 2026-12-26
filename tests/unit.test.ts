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
  sql.exec(['0001_init','0002_playground','0003_visits','0004_benchmark','0005_visit_context','0006_traffic_signals'].map(name=>readFileSync('migrations/'+name+'.sql','utf8')).join('\n'))
  const db={
    prepare(query:string){
      const statement=sql.prepare(query)
      let args:any[]=[]
      return {
        bind(...items:any[]){args=items;return this},
        run(){return statement.run(...args)},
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
    const a=await practiceSubmit(db,{run_id,answer:dailySet(day).parcel},new Request('http://localhost/api/playground/submit'),undefined,after)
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
import {publicKeys,verifyChatGPT} from '../src/signature'
import {identify,ipPrefixes} from '../src/source'
import {infer,journeys} from '../src/journeys'
import {flags,type VisitEvent} from '../src/model'
import {record,observe,referral} from '../src/visits'

describe('request-specific evidence',()=>{
  test('valid Ed25519, duplicate receipt, method, path, expiry, untrusted key, authority-only signature',async()=>{
    const {db,sql}=database()
    const pair=await crypto.subtle.generateKey('Ed25519',true,['sign','verify'])
    const jwk=await crypto.subtle.exportKey('jwk',pair.publicKey)
    const kid='a'.repeat(43),created=Math.floor(Date.now()/1000),time=created*1000
    const keys=publicKeys(JSON.stringify({keys:[{...jwk,kid,nbf:created-60,exp:created+500}]}))
    const signed=async(full:boolean)=>{
      const fields=[['@authority','test.example'],...(full?[['@method','POST'],['@path','/api/high-five']]:[]),['signature-agent','"https://chatgpt.com"']]
      const params='('+fields.map(([name])=>'"'+name+'"').join(' ')+');created='+created+';keyid="'+kid+'";expires='+(created+60)+';nonce="fixture1";tag="web-bot-auth";alg="ed25519"'
      const input=fields.map(([name,value])=>'"'+name+'": '+value).join('\n')+'\n"@signature-params": '+params
      const signature=await crypto.subtle.sign('Ed25519',pair.privateKey,new TextEncoder().encode(input))
      return new Request('https://test.example/api/high-five',{method:'POST',headers:{'Signature-Agent':'"https://chatgpt.com"',
        'Signature-Input':'sig1='+params,'Signature':'sig1=:'+Buffer.from(signature).toString('base64')+':'}})
    }
    const req=await signed(true)
    const verify=(r:Request)=>verifyChatGPT(db,r,keys,time)
    expect(await verify(new Request(req.url,{headers:req.headers}))).toBeUndefined()
    expect(await verify(new Request('https://test.example/api/runs',{method:'POST',headers:req.headers}))).toBeUndefined()
    expect(await verifyChatGPT(db,req,keys,time+60000)).toBeUndefined()
    expect(await verifyChatGPT(db,req,[{...keys[0],kid:'b'.repeat(43)}],time)).toBeUndefined()
    sql.prepare('INSERT INTO directory VALUES (?,?,?)').run('openai',time+60000,JSON.stringify(keys))
    expect((await identify(db,req)).kind).toBe('agent_hint')
    expect(await identify(db,req,'192.0.2.1')).toMatchObject({kind:'agent_verified',evidence:'verified_signature'})
    expect(await verify(req)).toBe('signature_seen')
    expect(await verify(await signed(false))).toBe('signed_host')
    await cleanup(db,time+61000)
    expect(sql.prepare('SELECT * FROM signature_receipts').all()).toEqual([])
  })
  test('crawler and fetcher use only the correct fresh official network with a matching client',async()=>{
    const {db,sql}=database()
    const make=(ua:string)=>new Request('https://test.example/',{headers:{'User-Agent':ua}})
    const nets=ipPrefixes('{"prefixes":[{"ipv4Prefix":"192.0.2.0/25"},{"ipv6Prefix":"2001:db8::/64"}]}')
    expect(()=>ipPrefixes('{"prefixes":[{"ipv4Prefix":"0.0.0.0/0"}]}')).toThrow()
    for(const name of ['gpt','user','bing','google','claudesearch']) sql.prepare('INSERT INTO directory VALUES (?,?,?)')
      .run(name,Date.now()+(name==='bing'?-5000:60000),JSON.stringify(nets))
    for(const name of ['GPTBot','Googlebot','Claude-SearchBot']) expect(await identify(db,make(name+'/1.0'),'192.0.2.2'))
      .toMatchObject({kind:'crawler',service:name,evidence:'verified_ip'})
    expect(await identify(db,make('ChatGPT-User/1.0'),'2001:db8::5')).toMatchObject({kind:'fetcher',evidence:'verified_ip'})
    expect((await identify(db,make('bingbot'),'192.0.2.2')).evidence).toBe('no_directory')
    expect((await identify(db,make('GPTBot'),'192.0.2.192')).evidence).toBe('ip_mismatch')
    expect((await identify(db,make('GPTBot'))).evidence).toBe('header_only')
    expect((await identify(db,make('GPTBot Googlebot'),'192.0.2.2')).kind).toBe('unknown')
    expect((await identify(db,make('Mozilla/5.0'),'192.0.2.2')).kind).toBe('unknown')
  })
})
test('visit estimates remain separate from per-request evidence',()=>{
  const base={kind:'unknown',flags:flags.js,first_input:100,span:2900,evidence:'none'} as VisitEvent
  const human={...base,flags:flags.js|flags.pointer|flags.scroll|flags.spaced}
  expect(infer([human]).kind).toBe('human_likely')
  expect(infer([{...human,span:2000}]).kind).toBe('unknown')
  expect(infer([{...human,flags:human.flags|flags.webdriver}]).kind).toBe('automation_likely')
  expect(infer([{...base,flags:flags.js|flags.registered}]).kind).toBe('unknown')
  expect(infer([{...base,channel:'webmcp'}]).kind).toBe('agent_hint')
  expect(infer([{...base,flags:flags.js|flags.invoked}]).kind).toBe('agent_hint')
  expect(infer([{...human,evidence:'conflict'}]).kind).toBe('unknown')
})
test('report redacts identifiers, handles privacy controls and isolates owner and tab activity',async()=>{
  const {db,sql}=database()
  const visit=crypto.randomUUID()
  const headers={'X-Ahf-Visit':visit,'Referer':'https://github.com/private/path?q=secret','User-Agent':'Mozilla secret'}
  const req=new Request('https://test.example/',{headers})
  expect(referral('https://github.com.bad.example')).toBe('other')
  const page=await record(db,req,undefined,now-3000,'page','/','github')
  const observed={page,visit,first:500,flags:flags.js|flags.pointer,span:1000}
  await observe(db,req,observed,now)
  await expect(observe(db,req,{...observed,kind:'agent_verified'},now)).rejects.toThrow()
  await record(db,req,undefined,now-1000,'file','/llms.txt','owner')
  await record(db,req,undefined,now,'start','/','github')
  for(const name of ['DNT','Sec-GPC']) await record(db,new Request(req.url,{headers:{...headers,[name]:'1'}}),undefined,now,'page','/','github')
  const all=await summarize(db,options,now)
  expect(all.events).toHaveLength(3)
  expect(journeys(all.events)).toHaveLength(2)
  expect(JSON.stringify(all)).not.toContain(visit)
  expect(JSON.stringify(all)).not.toContain('secret')
  const external=await summarize(db,{...options,owner:false},now)
  expect(external.events.map(r=>r.action)).toEqual(['page','start'])
  expect(external.events[0]).toMatchObject({flags:3,kind:'unknown',ref:'github.com'})
  await cleanup(db,now+TTL)
  expect(sql.prepare('select * from visit_events').all()).toHaveLength(0)
})
test('server evidence covers older events even when the route view is paged',async()=>{
  const {db,sql}=database()
  const insert=sql.prepare(`INSERT INTO visit_events(id,visit,at,via,ref,country,resource,action,kind,provider,service,evidence)
    VALUES(?,?,?,'github','none','','/','page','crawler','other','Googlebot','verified_ip')`)
  for(let i=0;i<503;i++) insert.run('event-'+i,'tab-'+i,now-503+i)
  const latest=await summarize(db,options,now)
  const older=await summarize(db,{...options,eventPage:1},now)
  expect(latest.eventCount).toBe(503)
  expect(latest.events.length).toBe(500)
  expect(older.events.length).toBe(3)
  expect(older.events.at(-1)!.at).toBeLessThan(latest.events[0].at)
  expect(older.evidenceCounts).toEqual([{kind:'crawler',service:'Googlebot',evidence:'verified_ip',n:503,pages:503,files:0,fives:0}])
})
import {mark,problems,lookup} from '../src/benchmark'
import {statistics} from '../src/observatory'
import {home} from '../src/pages'
test('daily benchmark has ten independent points, no credit for a forged tool or missing high five',()=>{
  for(let i=0;i<365;i++){
    const d=edition(now+i*DAY),p=problems(d)
    const input={gate:p.gate,ref:p.parcel.reference,dest:p.parcel.destination,service:p.parcel.service,
      count:String(p.ready.length),weight:String(p.ready.reduce((s,v)=>s+v.kg,0)),parcel:p.csvRow.id,
      flight:p.jsonRow.departure,choice:p.best.flight,latest:p.latest,retry:p.retry,beacon:'EXAMPLE'}
    expect(mark(d,input,'EXAMPLE',true)).toBe(1023)
    expect(mark(d,input,null,false)).toBe(255)
    expect(mark(d,{},null,false)).toBe(0)
    expect(()=>mark(d,{...input,score:10},null,false)).toThrow()
  }
})
test('observatory suppresses small cells, excludes today and owner, and never returns raw records',async()=>{
  const {db,sql}=database()
  const at=Math.floor(now/DAY)*DAY
  const add=sql.prepare(`INSERT INTO visit_events(id,visit,at,via,ref,country,resource,action,kind,provider,service,evidence)
    VALUES(?, 'secret-session',?,?,'none','US','/','page','crawler','other',?,'verified_ip')`)
  for(let i=0;i<16;i++) add.run('e'+i,i>12?at:at-1000,i===12?'owner':'github',i<8?'Googlebot':'bingbot')
  const insert=sql.prepare(`INSERT INTO benchmarks(id,via,edition,started,finished,mask,receipt) VALUES(?,?,?,?,?,?,?)`)
  for(let i=0;i<12;i++)insert.run('b'+i,i===11?'owner':'github',edition(at-DAY),at-2000,i===10?at:at-1,1021,'private-code'+i)
  const data=await statistics(db,now)
  expect(data.days).toHaveLength(7)
  expect(data.days.at(-1)?.events).toBe(10)
  expect(data.days[0].events).toBeNull()
  expect(data.confirmedRequests).toEqual([{service:'Googlebot',type:'crawler',events:5}])
  expect(data.benchmarks).toBe(10)
  expect(data.difficulty[0]).toEqual({skill:'Fill a form',missedPercent:100})
  expect(JSON.stringify(data)).not.toMatch(/secret-session|private-code|bingbot|receipt|visit_id/)
  expect(await statistics(db,now)).toEqual(data)
  expect((await statistics(db,now+9*DAY)).difficulty).toEqual([])
})
test('benchmark result expiry and site-specific Google tag',async()=>{
  const {db,sql}=database()
  const id=crypto.randomUUID()
  sql.prepare("INSERT INTO benchmarks(id,via,edition,started,finished,mask,receipt) VALUES('private','owner',?,?,?,?,?)")
    .run(edition(now),now-300,now,1023,id)
  expect((await lookup(db,id,'https://test.example',now))?.score).toBe(10)
  expect(await lookup(db,id,'https://test.example',now+TTL)).toBeNull()
  await cleanup(db,now+TTL)
  expect(sql.prepare('SELECT * FROM benchmarks').all()).toHaveLength(0)
  expect(home('https://test.example',false,false,'X'.repeat(30))).toContain('google-site-verification')
  expect(home('https://test.example',false,false,'"><script>')).not.toContain('google-site-verification')
})

import {context,networkName} from '../src/context'
import {assess} from '../src/journeys'
describe('visit explanations and attribution',()=>{
  const base={at:now,resource:'/',action:'page',flags:0,kind:'unknown',service:'',span:0,
    evidence:'none',first_input:null,channel:''} as VisitEvent
  test('legacy rows are re-evaluated in reports without replacing originals or crediting the goal',async()=>{
    const {db,sql}=database()
    const insert=sql.prepare(`INSERT INTO visit_events(id,visit,at,via,ref,country,resource,action,kind,provider,service,evidence,flags)
      VALUES(?,?,?,'unmarked','none','',?,?,'unknown','unknown','','none',?)`)
    insert.run('one','v1',now-2000,'/','page',0)
    insert.run('two','v2',now-200,'/','page',flags.js|flags.registered)
    insert.run('three','v3',now-200,'/','page',flags.js|flags.pointer|flags.scroll)
    insert.run('four','v3',now-100,'/','high_five',0)
    insert.run('five','v4',now-100,'/sitemap.xml','file',0)
    const result=await summarize(db,options,now)
    expect(Object.values(result.assessments).map(r=>r.profile)).toEqual(['http','passive','interactive','discovery'])
    expect(result.events.every(e=>e.network===null&&e.kind==='unknown')).toBe(true)
    expect(result.assessments[3]).toMatchObject({confidence:'low',completion:100,candidate:''})
    expect(result.goal).toEqual([])
    expect(sql.prepare("SELECT count(*) n FROM visit_events WHERE kind='unknown' AND client IS NULL").get()?.n).toBe(5)
  })
  test('data requests, network, browser capabilities, prefetch and short clicks do not imply an agent',()=>{
    for(const entry of [{network:'OpenAI'},{network:'Amazon / AWS',client:'Chromium'},
      {resource:'/api/v1/flights',action:'file'},{flags:flags.js|flags.registered|flags.visible},
      {flags:flags.pointer|flags.js,first_input:19},{kind:'automation_likely' as const,evidence:'prefetch'}]){
      expect(assess([{...base,...entry}]).candidate).toBe('')
    }
    const bot={...base,flags:flags.js|flags.webdriver}
    expect(assess([bot,{...base,action:'start'}]).candidate).toBe('')
    expect(assess([bot,{...base,action:'high_five'}])).toMatchObject({candidate:'automation',confidence:'medium'})
    expect(assess([{...base,channel:'webmcp'}])).toMatchObject({candidate:'possible',confidence:'medium'})
    expect(assess([{...base,kind:'agent_verified',evidence:'verified_signature'},base])).toMatchObject({candidate:'confirmed',confidence:'high'})
    expect(assess([{...base,evidence:'conflict',flags:flags.invoked}])).toMatchObject({profile:'conflict',candidate:''})
  })
  test('distinguishes official lists, previews, declared clients, conflicts and automation',async()=>{
    const {db,sql}=database()
    for(const [name,provider,kind] of [['Applebot','apple','crawler'],['CCBot','commoncrawl','crawler'],
      ['PerplexityBot','perplexity','crawler'],['Perplexity-User','perplexityuser','fetcher']]){
      sql.prepare('INSERT INTO directory VALUES(?,?,?)').run(provider,Date.now()+60000,'["192.0.2.0/24"]')
      const req=new Request('https://example.test',{headers:{'User-Agent':'Mozilla/5.0 (compatible; '+name+'/1.2)'}})
      expect(await identify(db,req,'192.0.2.9')).toMatchObject({kind,service:name,evidence:'verified_ip'})
      expect((await identify(db,req,'198.51.100.1')).evidence).toBe('ip_mismatch')
    }
    const parse=(ua:string)=>classify(new Headers({'User-Agent':ua}))
    expect(parse('Slackbot-LinkExpanding 1.0')).toMatchObject({service:'Slackbot-LinkExpanding',evidence:'preview_ua'})
    expect(parse('meta-externalagent/1.1')).toMatchObject({kind:'crawler',evidence:'header_only'})
    expect(parse('Bytespider')).toMatchObject({service:'Bytespider',evidence:'header_only'})
    expect(parse('curl/8.1')).toMatchObject({service:'curl',kind:'automation_likely'})
    expect(parse('Applebot/1.0 Bytespider')).toMatchObject({kind:'unknown',evidence:'conflict'})
    expect(assess([{...base,...parse('Discordbot/2.0')}]).profile).toBe('preview')
    expect(assess([{...base,...parse('CCBot/2.0'),evidence:'verified_ip'}]).profile).toBe('crawler_verified')
  })
  test('context keeps only labels and ignores spoofed or untrusted network and free-form input',()=>{
    const req=new Request('https://test.example/?utm_source=private&post=abc',{headers:{
      'User-Agent':'example Chrome/145.0 secret','Sec-Fetch-Site':'made-up','CF-ASN':'Amazon AWS'}})
    expect(context(req,true)).toEqual({network:'',client:'Chromium',campaign:'',navigation:''})
    Object.defineProperty(req,'cf',{value:{asOrganization:'Amazon.com, Inc. hidden organization'}})
    expect(context(req,false).network).toBe('')
    expect(context(req,true).network).toBe('Amazon / AWS')
    expect(networkName('Google Cloud')).toBe('Google Cloud')
    expect(networkName('T-Mobile')).toBe('Мобильный оператор')
    expect(networkName('Comcast Cable')).toBe('Провайдер связи')
    expect(networkName('Private organization')).toBe('Другая сеть')
  })
  test('first source survives report boundaries and a matching owner token never leaks',async()=>{
    const {db}=database(),id=crypto.randomUUID()
    const request=(path:string,origin=false)=>new Request('https://test.example/'+path,{headers:{'X-Ahf-Visit':id,
      ...(origin?{'Sec-Fetch-Site':'cross-site',Referer:'https://github.com/x?private=1'}:{})}})
    await record(db,request(''),undefined,now-DAY-200,'page','/','owner')
    await record(db,request('benchmark?utm_source=github&post=7',true),undefined,now-DAY-100,'page','/benchmark','community')
    await record(db,request(''),undefined,now-DAY+100,'page','/','unmarked')
    await record(db,request(''),undefined,now-DAY+300,'high_five','/','unmarked')
    const result=await summarize(db,{...options,owner:false},now)
    expect(result.events).toHaveLength(2)
    for(const e of result.events) expect(e).toMatchObject({entryVia:'community',entryNav:'cross-site',entryRef:'github.com',
      entryCampaign:'UTM · GitHub · Публикация №7',landing:'/benchmark',via:'unmarked'})
    expect(JSON.stringify(result.events)).not.toContain('private')
    expect(JSON.stringify(result)).not.toContain(id)
  })
})

import {correlate} from '../src/pulses'
import {registerPublication} from '../src/publications'
import {instrument,resourceResponse} from '../src/resources'
import {type Publication,type Report} from '../src/model'

describe('request groups, publication windows and resources',()=>{
  const page=(visit:number,ms:number,overrides:Partial<VisitEvent>={}):VisitEvent=>({
    visit,action:'page',via:'community',at:now+ms,resource:'/benchmark',country:'FI',network:null,
    campaign:null,kind:'unknown',service:'',flags:0,span:0,first_input:null,channel:'',evidence:'none',loads:null,
    ...overrides
  } as VisitEvent)
  const announcement:Publication={at:now,via:'community',path:'/benchmark',post:0,change:'published',tagged:1}
  function scan(rows:VisitEvent[],posts:Publication[]=[]) {
    const results:Report['assessments']={}
    for(const r of rows) results[r.visit]??=assess(rows.filter(x=>x.visit===r.visit))
    correlate(rows,posts,results)
    return results
  }
  test('an isolated pair needs a tight boundary, separate tabs and the same page, label and number',()=>{
    for(const next of [page(2,51),page(2,20,{via:'owner'}),page(2,20,{via:'unmarked'}),
      page(2,20,{resource:'/'}),page(1,20),page(2,20,{campaign:'Публикация №2'})]){
      expect(scan([page(1,0),next])[1].profile).toBe('http')
    }
    const a=scan([page(1,0,{country:'BE'}),page(2,50),page(3,500,{network:'Amazon / AWS'}),page(4,1100)])
    expect(a[1].burst).toEqual({start:now,count:3,span:500,countries:['BE','FI'],networks:['Amazon / AWS']})
    expect(a[2]).toMatchObject({profile:'burst',confidence:'low',candidate:''})
    expect(a[4].profile).toBe('http')
  })
  test('clusters preserve strong evidence, owner separation and distinct visit counts',()=>{
    const a=scan([page(1,0),page(2,1,{kind:'agent_verified',evidence:'verified_signature'}),
      page(3,3,{kind:'crawler',evidence:'verified_ip'}),page(4,4,{via:'owner'}),page(5,5,{loads:5}),
      page(6,6,{flags:flags.js}),page(6,7)], [announcement])
    expect(a[1].burst?.count).toBe(5)
    expect(a[2].profile).toBe('agent_verified')
    expect(a[3].profile).toBe('crawler_verified')
    expect(a[4].after).toBeUndefined()
    expect(a[4].burst).toBeUndefined()
    expect(a[5].profile).toBe('assets')
    expect(a[6].profile).toBe('passive')
  })
  test('matches only forward in time, uses the last matching update and keeps legacy sources tentative',()=>{
    const a=scan([page(1,-1),page(2,0),page(3,3000),page(4,60000),page(5,60001),page(6,62000,{via:'unmarked'})],
      [announcement,{...announcement,at:now+61000,tagged:0,change:'edited'}])
    expect(a[1].after).toBeUndefined()
    expect(a[2]).toMatchObject({profile:'burst',after:{delay:0,count:3}})
    expect(a[3]).toMatchObject({profile:'post_wave',reason:'tagged_wave',candidate:'',after:{delay:3000,count:3}})
    expect(a[4].after?.delay).toBe(60000)
    expect(a[5].after).toBeUndefined()
    expect(a[6].after).toMatchObject({tagged:0,delay:1000,change:'edited'})
    expect(a[6].profile).toBe('http')
    const b=scan([page(1,5000),page(2,11000),page(3,14000)], [announcement,{...announcement,change:'edited',at:now+10000}])
    expect(b[1].after?.count).toBe(1)
    expect(b[2].after).toMatchObject({count:2,delay:1000,change:'edited'})
  })
  test('numbered links use first observation until the owner records a publication',async()=>{
    const {db}=database()
    const req=new Request('https://test.example/benchmark?via=community&post=10')
    for(let i=0;i<3;i++)await record(db,req,undefined,now-30000+i*2000,'page','/benchmark','community')
    const report=()=>summarize(db,options,now)
    expect((await report()).assessments[1]).toMatchObject({profile:'post_wave',reason:'new_link',after:{change:'observed',post:10}})
    const p={...announcement,at:now-37000,post:10,tagged:true}
    await registerPublication(db,p,now)
    await registerPublication(db,p,now)
    const result=await report()
    expect(result.publications).toHaveLength(1)
    expect(result.assessments[2].after).toMatchObject({change:'published',delay:9000})
    for(const invalid of [{at:now+1},{path:'/admin'},{via:'owner'},{tagged:false},{post:1.5},{secret:1}]){
      await expect(registerPublication(db,{...p,...invalid},now)).rejects.toThrow()
    }
    await cleanup(db,now+TTL)
    expect((await report()).publications).toEqual([])
  })
  test('related rows around a pagination boundary contribute once without exposing the extra rows',async()=>{
    const {db,sql}=database()
    const add=sql.prepare(`INSERT INTO visit_events(id,visit,at,via,ref,country,resource,action,kind,provider,service,evidence)
      VALUES(?,?,?,'unmarked','none','','/','page','unknown','unknown','','none')`)
    for(let i=0;i<502;i++) add.run('e'+i,'v'+i,i<3?now-900000+i*200:now-510000+i*1000)
    const recent=await summarize(db,options,now),older=await summarize(db,{...options,eventPage:1},now)
    expect(recent.events.length).toBe(500)
    expect(older.events.length).toBe(2)
    expect(recent.assessments[recent.events[0].visit].burst?.count).toBe(3)
    expect(older.assessments[older.events[0].visit].burst?.span).toBe(400)
    expect(Object.keys(older.assessments)).toHaveLength(2)
    expect((await summarize(db,{...options,eventPage:2},now)).events).toEqual([])
  })
  test('real resource fetches are bounded, idempotent and cannot claim script execution',async()=>{
    const {db,sql}=database()
    const key=crypto.randomUUID(),origin='https://test.example',base=origin+'/_load/'+key
    const assets={fetch:async(url:string)=>new Response('data',{status:url.endsWith('play.js')?404:200})} as unknown as Fetcher
    const id=await record(db,new Request(origin),undefined,now-500,'page','/','github',undefined,'',key)
    const get=(path:string,at=now,init?:RequestInit)=>resourceResponse(new Request(base+path,init),db,assets,at)
    const check=()=>sql.prepare('SELECT loads,flags FROM visit_events WHERE id=?').get(id!)
    expect(instrument(home(origin,false),key).split('/_load/')).toHaveLength(4)
    await get('/assets/app.js',now,{method:'HEAD'})
    await get('/assets/app.js',now,{headers:{DNT:'1'}})
    await get('/assets/app.js',now,{headers:{'Sec-Fetch-Site':'cross-site'}})
    await get('/assets/app.js',now+120000)
    await get('/assets/play.js')
    expect(check()).toMatchObject({loads:0,flags:0})
    await get('/style.css')
    await get('/style.css')
    expect(check()).toMatchObject({loads:1,flags:0})
    await get('/assets/app.js')
    await get('/favicon.svg')
    expect(check()).toMatchObject({loads:7,flags:0})
    const result=await summarize(db,options,now)
    expect(result.assessments[1]).toMatchObject({profile:'assets',candidate:''})
    expect(JSON.stringify(result)).not.toContain(key)
    expect(result.eventCount).toBe(1)
  })
})

import {overview} from '../src/overview'
test('anonymous totals are numeric only, match visit inference and exclude owner records',async()=>{
  const {db,sql,add}=database()
  add('A','github','ui','agent_verified',true)
  add('B','prompt','webmcp','agent_hint',false)
  add('C','owner','ui','agent_verified',true)
  add('D','github',null,null,false)
  add('E','github','ui','unknown',false,now-8*DAY)
  const insert=sql.prepare(`INSERT INTO visit_events
    (id,visit,at,via,ref,country,resource,action,kind,provider,service,evidence,flags,channel,span,first_input)
    VALUES(?,?,?,?, 'secret.example','CY','/private','page',?,'private',?,?,?,?,?,?)`)
  const human=flags.js|flags.pointer|flags.scroll|flags.spaced
  const samples:Partial<VisitEvent>[][]=[
    [{kind:'agent_verified'},{evidence:'conflict'}],
    [{kind:'agent_hint',service:'host'},{kind:'fetcher',service:'host'}],
    [{kind:'crawler',service:'A'},{kind:'crawler',service:'B'}],
    [{kind:'crawler',evidence:'verified_ip'},{flags:flags.webdriver}],
    [{kind:'fetcher',service:'A'},{channel:'webmcp'}],
    [{kind:'agent_hint'}],[{flags:flags.invoked}],[{channel:'webmcp'}],
    [{flags:human,span:3000,first_input:500}],[{flags:human,span:3000,first_input:null}],
    [{flags:human|flags.webdriver,span:3000,first_input:100}],
    [{evidence:'prefetch'}],[{evidence:'prefetch'},{}],[{kind:'automation_likely'}],[{}]
  ]
  let n=0
  for(const [visit,rows] of samples.entries())for(const row of rows)
    insert.run(String(++n),String(visit),now-1000,'unmarked',row.kind??'unknown',row.service??'',row.evidence??'none',
      row.flags??0,row.channel??'',row.span??0,row.first_input??null)
  insert.run('owner','2',now-200,'owner','agent_verified','','none',0,'',0,null)
  const data=await summarize(db,{...options,owner:false},now)
  const labels=Object.values(data.assessments).map(a=>a.kind)
  const count=(kind:string)=>labels.filter(label=>label===kind).length
  const q=new URLSearchParams()
  const actual=await overview(db,q,now)
  expect(actual).toEqual({at:now,days:7,events:n,visits:samples.length,agents:count('agent_verified'),
    possible:count('agent_hint'),crawlers:count('crawler'),fetchers:count('fetcher'),automation:count('automation_likely'),
    humans:count('human_likely'),unknown:count('unknown'),starts:3,fives:2,checked:1,confirmed:1,solved:0,scored:0})
  expect((await overview(db,new URLSearchParams('days=14'),now)).fives).toBe(3)
  expect((await statistics(db,now)).highFives).toBeNull()
  sql.exec('DELETE FROM visit_events')
  expect(await overview(db,q,now+1000)).toEqual(actual)
  expect(await overview(db,q,now+300000)).toMatchObject({visits:0,events:0,agents:0,unknown:0})
})
test('anonymous counts include events beyond the 500-event owner page',async()=>{
  const {db,sql}=database()
  const insert=sql.prepare(`INSERT INTO visit_events(id,visit,at,via,ref,country,resource,action,kind,provider,service,evidence)
    VALUES(?,?,?,'github','','','','page',?,'','','none')`)
  for(let i=0;i<600;i++)insert.run(String(i),String(i%520),now-1000+i,i===0?'agent_verified':'unknown')
  expect(await overview(db,new URLSearchParams('days=1'),now)).toMatchObject({events:600,visits:520,agents:1,unknown:519})
})

test('owner high fives stay out of public totals and the default invitation funnel',async()=>{
  const {db,sql,add}=database()
  add('a','owner','ui','unknown',false)
  add('b','owner','ui','unknown',false)
  add('c','prompt',null,null,false)
  sql.prepare("INSERT INTO invitations VALUES ('shared',?)").run(now-2*HOUR)
  sql.exec("UPDATE runs SET invitation='shared' WHERE run_id IN ('b','c')")
  const external=await summarize(db,{...options,owner:false},now)
  expect(external.funnel).toEqual({started:1,completed:0,verified:0})
  expect(external.invites).toEqual({sent:1,opened:1,completed:0,verified:0})
  expect(external.feed).toEqual([])
  expect(await overview(db,new URLSearchParams(),now)).toMatchObject({starts:1,fives:0})
  const all=await summarize(db,{...options,owner:true},now)
  expect(all.funnel).toEqual({started:3,completed:2,verified:0})
  expect(all.invites).toEqual({sent:1,opened:1,completed:1,verified:0})
})
