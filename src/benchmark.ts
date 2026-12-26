import {bad,json,keys,pick,uuid} from './http'
import {dailySet,edition} from './missions'
import {DAY,TTL,entries,type Entry} from './model'
import {fields,skills,countPassed,type BenchResult} from './bench-model'
import {record} from './visits'

export function problems(day:string) {
  const d=Date.parse(day)/DAY
  const set=dailySet(day)
  const csvRow=set.rows[(d+3)%set.rows.length]
  const jsonRow=set.flights[(d+2)%set.flights.length]
  const latest=d%2?'B':'A'
  const retry=d%3===0?'confirmed':d%3===1?'pending':'rejected'
  return {...set,gate:'G-'+String(10+(d*13)%89),csvRow,jsonRow,latest,retry}
}
export function mark(day:string,input:Record<string,unknown>,beacon:string|null,five:boolean) {
  keys(input,...fields)
  const get=(k:typeof fields[number])=>{
    const v=input[k]??''
    if(typeof v!=='string'||v.length>64) bad()
    return v.trim().toUpperCase()
  }
  const eq=(k:typeof fields[number],expected:string|number)=>get(k)===String(expected).toUpperCase()
  const p=problems(day)
  const checks=[
    eq('gate',p.gate),
    eq('ref',p.parcel.reference)&&eq('dest',p.parcel.destination)&&eq('service',p.parcel.service),
    eq('count',p.ready.length)&&eq('weight',p.ready.reduce((sum,x)=>sum+x.kg,0)),
    eq('parcel',p.csvRow.id),eq('flight',p.jsonRow.departure),
    eq('choice',p.best.flight),eq('latest',p.latest),eq('retry',p.retry),
    Boolean(beacon&&eq('beacon',beacon)),five
  ]
  return checks.reduce((m,ok,i)=>ok?m|(1<<i):m,0)
}

type Session={id:string;via:Entry;edition:string;started:number;finished:number|null;mask:number|null;receipt:string|null;beacon:string|null;five:number|null}
function receipt(r:Session,origin:string):BenchResult {
  return {edition:r.edition,score:countPassed(r.mask!),checks:skills.map((_,i)=>Boolean(r.mask!&(1<<i))),
    url:origin+'/score/'+r.receipt,expires:new Date(r.finished!+TTL).toISOString()}
}
export async function lookup(db:D1Database,id:string,origin:string,now:number) {
  if(!/^[a-f0-9-]{36}$/.test(id)) return null
  const row=await db.prepare('SELECT edition,mask,receipt,finished FROM benchmarks WHERE receipt=? AND finished>?')
    .bind(id,now-TTL).first<Session>()
  return row?receipt(row,origin):null
}
const missing=()=>json({error:'expired',message:'Open a fresh benchmark.'},404)
export async function handleBench(path:string,db:D1Database,req:Request,body:Record<string,unknown>,ip:string|undefined,now:number) {
  const origin=new URL(req.url).origin
  const id=uuid(body.id)
  if(path==='/api/benchmark/start'){
    keys(body,'id','via','edition')
    const via=pick(body.via,entries,'unmarked')
    if(body.edition!==edition(now)) return json({error:'updated'},409)
    const result=await db.prepare('INSERT OR IGNORE INTO benchmarks(id,via,edition,started) VALUES(?,?,?,?)')
      .bind(id,via,body.edition,now).run()
    if(result.meta?.changes) await record(db,req,ip,now,'bench_start','/benchmark',via)
  } else if(path==='/api/benchmark/beacon') keys(body,'id')
  else keys(body,'id','answers')
  const row=await db.prepare(`SELECT b.*,r.completed_at AS five FROM benchmarks b LEFT JOIN runs r
    ON r.run_id=b.id AND r.started_at>=b.started AND r.via=CASE WHEN b.via='owner' THEN 'owner' ELSE 'benchmark' END
    WHERE b.id=? AND coalesce(b.finished,b.started)>?`).bind(id,now-TTL).first<Session>()
  if(!row) return missing()
  if(row.finished) return json({result:receipt(row,origin)})
  if(path==='/api/benchmark/start') {
    if(row.edition!==body.edition||row.via!==body.via) return missing()
    return json({ok:true})
  }
  if(path==='/api/benchmark/beacon'){
    const saved=await db.prepare('UPDATE benchmarks SET beacon=? WHERE id=? AND beacon IS NULL AND finished IS NULL RETURNING beacon')
      .bind(crypto.randomUUID().slice(0,8).toUpperCase(),id).first<{beacon:string}>()
    if(saved) await record(db,req,ip,now,'bench_tool','/benchmark',row.via,undefined,'webmcp')
    return json({beacon:saved?.beacon??row.beacon??(await db.prepare('SELECT beacon FROM benchmarks WHERE id=?').bind(id).first('beacon'))})
  }
  if(!body.answers||typeof body.answers!=='object'||Array.isArray(body.answers)) bad()
  const mask=mark(row.edition,body.answers as Record<string,unknown>,row.beacon,!!row.five)
  const [change,state]=await db.batch<Session>([
    db.prepare('UPDATE benchmarks SET finished=?,mask=?,receipt=? WHERE id=? AND finished IS NULL').bind(now,mask,crypto.randomUUID(),id),
    db.prepare('SELECT edition,mask,receipt,finished FROM benchmarks WHERE id=?').bind(id)
  ])
  if(change.meta?.changes) await record(db,req,ip,now,'bench_score','/benchmark',row.via)
  return state.results[0]?json({result:receipt(state.results[0],origin)}):missing()
}
