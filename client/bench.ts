import {visitHeaders,webMcp} from './visit'
import type {BenchResult} from '../src/bench-model'
const el=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
function copy(id:string,source:()=>string) {
  const b=el<HTMLButtonElement>(id)
  if(!b) return
  b.disabled=false
  b.onclick=async()=>{
    const s=source()
    try {await navigator.clipboard.writeText(s);el('copy-info').textContent='Copied.'}
    catch {
      const field=el<HTMLTextAreaElement>('mission-prompt')
      if(field) {field.hidden=false;field.select()}
      else el('copy-info').textContent=s
    }
  }
}
copy('copy-link',()=>location.origin+location.pathname)
copy('copy-mission',()=>el<HTMLTextAreaElement>('mission-prompt').value)
const form=el<HTMLFormElement>('bench')
if(form) setup()
function setup() {
  const {day,via}=form.dataset
  const owner=via==='owner'
  const state=history.state?.day===day?history.state:{id:crypto.randomUUID(),day}
  const id=state.id
  history.replaceState(state,'')
  const five=el<HTMLButtonElement>('bench-five'),submit=form.querySelector<HTMLButtonElement>('[type="submit"]')!
  const error=el('bench-error')
  const message=(e:unknown)=>{error.textContent=e instanceof Error?e.message:'Please try again.'}
  let busy=false,started:Promise<void>|undefined
  const goto=(r:BenchResult)=>location.replace(r.url+(owner?'?via=owner':''))
  async function post(path:string,body:object) {
    const res=await fetch('/api/'+path,{method:'POST',headers:{...visitHeaders(),'Content-Type':'application/json'},
      body:JSON.stringify(body),signal:AbortSignal.timeout(12000)})
    if(!res.ok) throw Error(res.status===409?'A new edition is available. Reload the page.':
      res.status===429?'Please retry in one minute.':res.status===404?'This attempt expired. Open a new benchmark.':'Could not save this step. Try again.')
    return await res.json() as {result?:BenchResult;code?:string;beacon?:string}
  }
  function start() {
    return started??=post('benchmark/start',{id,via,edition:day}).then(data=>{
      if(data.result) goto(data.result)
    }).catch(e=>{started=undefined;throw e})
  }
  function update() {
    const answers=Object.fromEntries(new FormData(form))
    const attempted=Array.from(form.querySelectorAll('.task')).filter(t=>Array.from(t.querySelectorAll<HTMLInputElement|HTMLSelectElement>('input,select')).some(x=>x.type==='radio'?(x as HTMLInputElement).checked:!!x.value.trim())).length+Number(!!state.paw)
    form.querySelector('progress')!.value=attempted
    el('progress').textContent=attempted+' of 10 attempted'
    return answers
  }
  function busyState(b:boolean) {
    busy=b
    five.disabled=b||!!state.paw
    submit.disabled=b
  }
  function displayPaw(){
    if(state.paw) el('paw-receipt').textContent=state.paw
    busyState(false)
    update()
  }
  form.oninput=()=>{update();void start().catch(message)}
  five.onclick=async()=>{
    if(busy||state.paw) return
    busyState(true)
    error.textContent=''
    try {
      await start()
      await post('runs',{run_id:id,via:owner?'owner':'benchmark',referrer_group:'none'})
      const receipt=await post('high-five',{run_id:id,channel:'ui'})
      if(!receipt.code) throw Error('Try the high five again.')
      state.paw=receipt.code
      history.replaceState(state,'')
    } catch(e){message(e)}
    finally {displayPaw()}
  }
  form.onsubmit=async e=>{
    e.preventDefault()
    if(busy) return
    busyState(true)
    error.textContent=''
    try {
      await start()
      const data=await post('benchmark/finish',{id,answers:update()})
      if(!data.result) throw Error('Score unavailable. Try again.')
      goto(data.result)
    } catch(e){message(e);busyState(false)}
  }
  form.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target instanceof HTMLInputElement&&e.target.type!=='radio') e.preventDefault()})
  addEventListener('hashchange',()=>history.replaceState(state,''))
  displayPaw()
  type Manager={registerTool:(tool:object,options:{signal:AbortSignal})=>void|Promise<void>;unregisterTool?:(name:string)=>void}
  let controller:AbortController|undefined
  async function register(){
    const context=(document as Document&{modelContext?:Manager}).modelContext
    const manager=context??(window as Window&{toolManager?:Manager}).toolManager
    const info=el('tool-state'),name='read_beacon'
    if(!manager?.registerTool) {info.textContent='WebMCP is unavailable in this browser. You can still score 9/10.';return}
    const current=controller=new AbortController()
    webMcp('supported')
    const props={description:'Read the one-time beacon for step 9 of this fictional benchmark. Starts an attempt if needed. No high five or final submission.',inputSchema:{type:'object',properties:{},additionalProperties:false}}
    try {
      await manager.registerTool({name,...(context?props:{naturalLanguageProperties:props}),execute:async(args:unknown={})=>{
        if(!args||typeof args!=='object'||Array.isArray(args)||Object.keys(args).length) throw TypeError('Expected empty input.')
        if(busy) throw Error('Try again after the page finishes saving.')
        webMcp('invoked')
        await start()
        const data=await post('benchmark/beacon',{id})
        if(!data.beacon) throw Error('Attempt already completed.')
        return {beacon:data.beacon}
      }},{signal:current.signal})
      if(manager.unregisterTool) current.signal.addEventListener('abort',()=>manager.unregisterTool!(name),{once:true})
      webMcp('registered')
      info.textContent='WebMCP tool registered.'
    } catch {webMcp('failed');info.textContent='Tool registration failed. Continue with the other tasks.'}
  }
  addEventListener('pagehide',()=>controller?.abort())
  addEventListener('pageshow',e=>{if(e.persisted)void register()})
  void register()
}
