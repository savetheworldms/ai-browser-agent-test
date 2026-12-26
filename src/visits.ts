import {instrument,optedOut} from './resources'
import {context} from './context'
import {bad,keys,pick,uuid,json} from './http'
import {entries,flags,type Entry} from './model'
import {identify,type Signal} from './source'

const lifetime=30*60000
export function referral(raw:string|null) {
  if(!raw) return 'none'
  try {
    const host=new URL(raw).hostname
    const names=['github.com','google.com','bing.com','yandex.ru','duckduckgo.com','chatgpt.com',
      'claude.ai','perplexity.ai','github.io','githubusercontent.com','github.dev','browser-use.com',
      'openai.com','copilot.microsoft.com','grok.com','you.com','poe.com','deepseek.com','brave.com',
      'news.ycombinator.com','discord.com','slack.com','telegram.org','facebook.com','threads.net','bsky.app',
      'google.co.uk','google.de','google.ru','google.fr','google.co.in','yandex.com','yahoo.com','baidu.com','kagi.com','gemini.google.com','reddit.com','linkedin.com','x.com','t.co','t.me']
    return names.reverse().find(n=>host===n||host.endsWith('.'+n))??'other'
  } catch {return 'other'}
}
function visitOf(req:Request,fallback:string) {
  try {return uuid(req.headers.get('X-Ahf-Visit'))} catch {return fallback}
}

export async function record(db:D1Database,req:Request,ip:string|undefined,at:number,
    action:string,resource:string,via?:Entry,signal?:Signal,channel='',loadKey:string|null=null) {
  if(optedOut(req)) return
  try {
    const s=signal??await identify(db,req,ip)
    const id=crypto.randomUUID()
    const {network,client,navigation,campaign}=context(req,!!ip)
    const source=via??pick(req.headers.get('X-Ahf-Via')??'',entries,'unmarked')
    const country=ip?String(req.cf?.country??''):''
    await db.prepare(`INSERT INTO visit_events
      (id,visit,at,via,ref,country,resource,action,kind,provider,service,evidence,channel,network,client,navigation,campaign,loads,load_key)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .bind(id,visitOf(req,id),at,source,req.method==='GET'?referral(req.headers.get('Referer')):'none',
        /^[A-Z]{2}$/.test(country)?country:'',resource,action,s.kind,s.provider,s.service,s.evidence,channel,network,client,navigation,campaign,loadKey?0:null,loadKey).run()
    return id
  } catch { /* Analytics must not prevent a receipt, check, or page load. */ }
}
export async function pageEvent(res:Response,db:D1Database,req:Request,ip:string|undefined,at:number,
    resource:string,via:Entry,s:Signal) {
  if(req.method!=='GET'||!res.ok||optedOut(req)) return res
  const html=res.headers.get('Content-Type')?.startsWith('text/html')
  const key=html?crypto.randomUUID():null
  const id=await record(db,req,ip,at,html?'page':'file',resource,via,s,'',key)
  if(!key||!id) return res
  const body=(await res.text()).replace('<head>',`<head><meta name="ahf-page" content="${id}">`)
  return new Response(instrument(body,key),{status:res.status,headers:res.headers})
}

export async function observe(db:D1Database,req:Request,body:Record<string,unknown>,now:number) {
  keys(body,'page','visit','flags','first','span')
  const page=uuid(body.page),visit=uuid(body.visit)
  const {flags:bits,first,span}=body
  if(typeof bits!=='number'||!Number.isInteger(bits)||bits<1||bits>8191||!(bits&flags.js)||
    typeof span!=='number'||!Number.isInteger(span)||span<0||span>lifetime||
    (first!==null&&(typeof first!=='number'||!Number.isInteger(first)||first<0||first>span))) bad()
  if(!optedOut(req)) {
    // The browser can only enrich a fresh page and cannot change its server evidence or move it twice.
    await db.prepare(`UPDATE visit_events SET visit=?,flags=flags|?,first_input=coalesce(first_input,?),span=max(span,?)
      WHERE id=? AND (visit=id OR visit=?) AND action='page' AND at>=? AND at<=?`)
      .bind(visit,bits,first,span,page,visit,now-lifetime,now).run()
  }
  return json({ok:true})
}
