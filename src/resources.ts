import {loadBits} from './model'

// Only rewrite existing same-site resources. No extra pixels, redirects or browser cookies.
// The one-page resource ticket differs from both the page beacon and the tab identifier.
export function instrument(html:string,key:string) {
  const base='/_load/'+key
  return html.replace('href="/style.css','href="'+base+'/style.css')
    .replace('<img src="/favicon.svg"', '<img src="'+base+'/favicon.svg"')
    .replace(/<script defer src="(\/assets\/(?:app|bench|play|guides|visit)\.js)/,'<script defer src="'+base+'$1')
}

const paths=new Map<string,number>([
  ['/style.css',loadBits.css],['/favicon.svg',loadBits.image],
  ...['app','bench','play','guides','visit'].map(name=>['/assets/'+name+'.js',loadBits.script] as [string,number])
])
export function optedOut(req:Request) {
  return req.headers.get('Sec-GPC')==='1'||req.headers.get('DNT')==='1'
}
export async function resourceResponse(req:Request,db:D1Database,assets:Fetcher,at:number,ctx?:ExecutionContext) {
  const url=new URL(req.url)
  const match=/^\/_load\/([a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})(\/.*)$/.exec(url.pathname)
  const bit=match&&paths.get(match[2])
  if(!match||!bit||!['GET','HEAD'].includes(req.method)) return new Response(null,{status:404})
  const [,key,path]=match
  const file=await assets.fetch(new URL(path,url.origin).href,{method:req.method,redirect:'manual'})
  if(!file.ok) return new Response(null,{status:404})
  const headers=new Headers(file.headers)
  headers.set('Cache-Control','private, no-store')
  headers.set('Referrer-Policy','no-referrer')
  headers.set('X-Robots-Tag','noindex')
  headers.set('X-Content-Type-Options','nosniff')
  if(req.method==='GET'&&!optedOut(req)&&req.headers.get('Sec-Fetch-Site')!=='cross-site') {
    // At most one change per category for a fresh tracked page. Never block rendering on telemetry.
    const save=async()=>{
      try {
        await db.prepare(`UPDATE visit_events SET loads=loads|?,
          load_key=CASE WHEN (loads|?)=7 THEN NULL ELSE load_key END
          WHERE load_key=? AND action='page' AND at BETWEEN ? AND ? AND (loads&?)=0`)
          .bind(bit,bit,key,at-120000,at,bit).run()
      } catch { /* Serve the public resource even if metrics are unavailable. */ }
    }
    if(ctx) ctx.waitUntil(save())
    else await save()
  }
  return new Response(file.body,{status:file.status,headers})
}
