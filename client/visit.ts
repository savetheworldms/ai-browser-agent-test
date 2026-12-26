import {entries,flags} from '../src/model'

const page=document.querySelector<HTMLMetaElement>('meta[name="ahf-page"]')?.content
const via=entries.find(x=>x===new URLSearchParams(location.search).get('via'))??'unmarked'
const storageKey='ahf:visit:'+(via==='owner'?'owner':'public')
const idle=30*60*1000
let visit=crypto.randomUUID() as string, last=Date.now()
if(page) {
  try {
    const saved=JSON.parse(sessionStorage.getItem(storageKey)??'null')
    if(saved&&saved.at<=last&&last-saved.at<idle&&typeof saved.visit==='string'&&/^[a-f0-9-]{36}$/.test(saved.visit)) visit=saved.visit
  } catch { /* Storage is optional. */ }
}
function touch() {
  const at=Date.now()
  if(at<last||at-last>=idle) visit=crypto.randomUUID()
  last=at
  try {sessionStorage.setItem(storageKey,JSON.stringify({visit,at}))} catch { /* One page only. */ }
}
export function visitHeaders():Record<string,string> {
  if(!page) return {}
  touch()
  flush()
  return {'X-Ahf-Visit':visit,'X-Ahf-Via':via}
}
const started=performance.now()
const elapsed=()=>Math.min(idle,Math.round(performance.now()-started))
let bits=flags.js|(navigator.webdriver?flags.webdriver:0),first:number|null=null,sent=0
let timer=0
function flush() {
  clearTimeout(timer)
  if(!page||elapsed()>=idle||bits===sent) return
  touch()
  sent=bits
  void fetch('/api/visit',{method:'PUT',keepalive:true,headers:{'Content-Type':'application/json'},
    body:JSON.stringify({page,visit,flags:bits,first,span:elapsed()})}).catch(()=>{})
}
export function webMcp(state:'supported'|'registered'|'failed'|'invoked') {
  bits|=flags[state]
  if(state==='invoked') flush()
  else if(state!=='supported') timer=window.setTimeout(flush,50)
}

if(page) {
  // Link the page before a fast client can finish a task and close the tab.
  flush()
  // One coarse visibility signal per page. Never collect field values or key codes.
  let visibilityTimer=0
  function visible() {
    clearTimeout(visibilityTimer)
    if(!document.hidden&&!(bits&flags.visible)) visibilityTimer=window.setTimeout(()=>{
      if(!document.hidden) {bits|=flags.visible;flush()}
    },5000)
  }
  visible()
  document.addEventListener('visibilitychange',visible)
  for(const [event,mask] of [['pointerdown',flags.pointer],['keydown',flags.keyboard],['scroll',flags.scroll],['input',flags.edit]] as const) {
    addEventListener(event,e=>{
      if(!e.isTrusted||document.hidden||elapsed()>=idle) return
      const previous=bits
      first??=elapsed()
      if(elapsed()-first>=2500) bits|=flags.spaced
      bits|=mask
      if(e instanceof PointerEvent&&e.pointerType==='touch') bits|=flags.touch
      if(previous!==bits) {
        clearTimeout(timer)
        timer=window.setTimeout(flush,350)
      }
    },{passive:true,capture:true})
  }
  addEventListener('pagehide',flush)
  document.addEventListener('visibilitychange',()=>{if(document.hidden) flush()})
  // Fetch only same-origin downloadable data with a tab header, never put visit IDs in links.
  document.addEventListener('click',async e=>{
    if(e.defaultPrevented||e.button!==0||e.ctrlKey||e.shiftKey||e.metaKey||e.altKey) return
    const a=e.target instanceof Element?e.target.closest<HTMLAnchorElement>('a[href]'):null
    if(!a||a.origin!==location.origin||!(a.hasAttribute('download')||a.pathname==='/playground/cargo.csv')) return
    if(!/^\/(?:guides|playground|api\/v1)\/[a-z0-9./-]+\.(csv|json)$/.test(a.pathname)) return
    e.preventDefault()
    const href=a.href
    try {
      const result=await fetch(href,{headers:visitHeaders(),redirect:'error',cache:'no-store'})
      if(!result.ok) throw Error()
      const link=document.createElement('a')
      link.download=a.download||result.headers.get('Content-Disposition')?.match(/filename="([a-z0-9.-]+)"/)?.[1]||'cargo.csv'
      link.href=URL.createObjectURL(await result.blob())
      link.click()
      setTimeout(()=>URL.revokeObjectURL(link.href),30000)
    } catch {location.assign(href)}
  })
}
