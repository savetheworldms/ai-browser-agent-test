import {visitHeaders,webMcp} from './visit'
import {isGuideTag,normalizeCode, taskNames, type Task, vias, type Completion, type Channel, type Via} from '../src/model'

const el=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
const main=document.querySelector('main')!
const five=el<HTMLButtonElement>('five'), status=el('status')
const source=new URLSearchParams(location.search).get('via') as Via
const via=vias.includes(source)?source:'unmarked'
const keepSource=via==='github'||isGuideTag(via)
const invite=(via==='prompt'||keepSource)?location.hash.match(/^#invite=([a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})$/)?.[1]:undefined
let runId:string=history.state?.run_id??crypto.randomUUID()
const remember=()=>history.replaceState({...history.state,run_id:runId},'')
remember()
// A native fragment navigation creates an empty history entry before hashchange.
// Save the test ID in the new entry synchronously, even on an immediate reload.
for (const link of document.querySelectorAll<HTMLAnchorElement>('a[href="#verify"], a[href="#how"], a[href="/#how"]')) {
  link.onclick=event=>{
    if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey) return
    event.preventDefault()
    if(location.hash!==link.hash) history.pushState({...history.state,run_id:runId},'',link.hash)
    el(link.hash.slice(1)).scrollIntoView()
    if(link.hash==='#verify') el('code').focus({preventScroll:true})
  }
}
addEventListener('popstate',remember)
addEventListener('hashchange',remember)

function referral() {
  if(!document.referrer) return 'none'
  const host=new URL(document.referrer).hostname
  if(/(^|\.)github\.com$/.test(host)) return 'github'
  if(/(^|\.)(bing\.com|google\.[a-z.]+|duckduckgo\.com|yandex\.ru)$/.test(host)) return 'search'
  if(/(^|\.)(chatgpt\.com|claude\.ai|perplexity\.ai)$/.test(host)) return 'ai'
  return 'other'
}
class Failure extends Error {
  constructor(public status:number) {super('Request failed')}
}
async function post<T>(path:string,body:object):Promise<T> {
  const response=await fetch('/api/'+path,{method:'POST',headers:{...visitHeaders(),'Content-Type':'application/json'},
    body:JSON.stringify(body),signal:AbortSignal.timeout(10000)})
  if(!response.ok) throw new Failure(response.status)
  return response.json()
}
const message=(error:unknown,fallback:string)=>error instanceof Failure&&error.status===429?'Too many requests. Please try again in one minute.':fallback
let saved:Completion|undefined, initializing:Promise<boolean>|undefined, sending:Promise<Completion>|undefined
function show(data:Completion,animate=false) {
  if(saved) return
  saved={ok:true,code:data.code,completed_at:data.completed_at,channel:data.channel}
  el('start').hidden=true
  el('result').hidden=false
  status.className='success'
  const code=document.createElement('strong')
  code.textContent=data.code
  status.replaceChildren('High five received!',code)
  if(animate) {
    document.querySelector('.cat')!.classList.add('hit')
    el('copy-code').focus({preventScroll:true})
    el('result').scrollIntoView({block:'nearest'})
  }
}
function init() {
  history.replaceState({...history.state,hasRun:true},'')
  return initializing??=post<Partial<Completion>>('runs',{run_id:runId,via,referrer_group:referral(),invitation:invite})
    .then(row=>{if(row.code) show(row as Completion);return true})
    .catch(error=>{
      initializing=undefined
      status.textContent=message(error,"We couldn't prepare this test. Press High five to retry.")
      if(error instanceof Failure&&error.status===404) {
        runId=crypto.randomUUID()
        remember()
      }
      return false
    })
}
async function send(channel:Channel) {
  five.disabled=true
  five.querySelector('span')!.textContent='Sending…'
  status.textContent=''
  try {
    if(!await init()) throw Error('Could not start this test.')
    if(saved) return saved
    const response=await post<Completion>('high-five',{run_id:runId,channel})
    show(response,true)
    return response
  } catch(error) {
    status.textContent=message(error,"We couldn't confirm the high five. Try again.")
    if(error instanceof Failure&&error.status===404) initializing=undefined
    throw error
  } finally {
    five.disabled=false
    five.querySelector('span')!.textContent='High five'
  }
}
function complete(channel:Channel) {
  if(saved) return Promise.resolve(saved)
  return sending??=send(channel).finally(()=>{sending=undefined})
}
five.onclick=()=>void complete('ui').catch(()=>{})
five.disabled=false
el('reset').onclick=()=>{
  runId=crypto.randomUUID()
  remember()
  saved=undefined
  initializing=undefined
  status.replaceChildren()
  status.className=''
  el('start').hidden=false
  el('result').hidden=true
  document.querySelector('.cat')!.classList.remove('hit')
  el('copy-code').querySelector('span')!.textContent='Copy code'
  five.focus()
  void init()
}
el('copy-code').onclick=async()=>{
  if(!saved) return
  try {
    await navigator.clipboard.writeText(saved.code)
    el('copy-code').querySelector('span')!.textContent='Copied'
  } catch {
    const selection=getSelection()
    selection?.selectAllChildren(status.querySelector('strong')!)
    el('copy-code').querySelector('span')!.textContent='Copy selection'
  }
}

const dialog=el<HTMLDialogElement>('instructions')
const promptText=el<HTMLTextAreaElement>('prompt-text')
let invitation=''
async function copyPrompt() {
  const id=invitation
  try {
    await navigator.clipboard.writeText(promptText.value)
    el('copy-state').textContent='Copied. Paste this task into your browser agent.'
    if(via!=='owner') void post('invites',{invitation:id}).catch(()=>{})
  } catch {
    el('copy-state').textContent='Copy this task and paste it into your browser agent.'
    promptText.focus()
    promptText.select()
  }
}
el('prompt').onclick=()=>{
  invitation=crypto.randomUUID()
  const query=via==='owner'?'owner':(keepSource?via:'prompt')+'#invite='+invitation
  promptText.value=`Open ${main.dataset.origin}/?via=${query} in your browser. Give the cat one high five. Return the exact confirmation code shown after the action and the page URL. If you cannot complete the test, tell me where you stopped.`
  el('copy-state').textContent=''
  dialog.showModal()
  void copyPrompt()
}
el<HTMLButtonElement>('prompt').disabled=false
el('recopy').onclick=copyPrompt
dialog.querySelector<HTMLButtonElement>('.close')!.onclick=()=>dialog.close()

const input=el<HTMLInputElement>('code'),verdict=el('verdict'),form=el<HTMLFormElement>('checker')
input.oninput=()=>{verdict.replaceChildren();verdict.className=''}
form.onsubmit=async event=>{
  event.preventDefault()
  const code=normalizeCode(input.value)
  verdict.className=''
  if(!code) {verdict.textContent='Enter PAW or LAB and 12 code characters. Check for typos.';return}
  const submit=form.querySelector('button')!
  submit.disabled=true
  verdict.textContent='Checking…'
  try {
    const data=await post<{valid:boolean;completed_at:string;channel:Channel;task?:Task;edition?:string}>('verify',{code})
    if(normalizeCode(input.value)!==code) return
    if(!data.valid) {verdict.textContent='Code not found or expired.';return}
    const title=document.createElement('b'),detail=document.createElement('small')
    title.textContent=data.task?'Valid mission · '+taskNames[data.task]:'Valid high five'
    detail.textContent='This code confirms a completed action. It doesn’t identify who performed it.'
    verdict.className='success'
    verdict.replaceChildren(title,data.completed_at.slice(0,19).replace('T',' ')+' UTC · '+(data.task?'Edition '+data.edition:data.channel==='ui'?'Button':'WebMCP'),detail)
  } catch (err) {
    verdict.textContent=message(err,"We couldn't check this code. Please try again.")
  } finally {submit.disabled=false}
}

form.querySelector('button')!.disabled=false

type Manager={registerTool:(tool:object,options:{signal:AbortSignal})=>void|Promise<void>;unregisterTool?:(name:string)=>void}
let registration:AbortController|undefined
async function register() {
  if(registration) return
  const context=(document as Document&{modelContext?:Manager}).modelContext
  const manager=context??(window as Window&{toolManager?:Manager}).toolManager
  if(!manager?.registerTool) return
  webMcp('supported')
  const controller=registration=new AbortController()
  const name='give_high_five'
  const properties={
    description:'Give the cat one high five in this browser test and return its confirmation code. This records one test action.',
    inputSchema:{type:'object',properties:{},additionalProperties:false}
  }
  try {
    await manager.registerTool({
      name,...(context?properties:{naturalLanguageProperties:properties}),
      execute:async(input:unknown={})=>{
        if(!input || typeof input!=='object' || Array.isArray(input) || Object.keys(input).length) throw TypeError('Expected an empty object.')
        webMcp('invoked')
        return complete('webmcp')
      }
    },{signal:controller.signal})
    webMcp('registered')
    if(manager.unregisterTool) controller.signal.addEventListener('abort',()=>manager.unregisterTool!(name),{once:true})
  } catch { webMcp('failed');controller.abort() }
}
addEventListener('pagehide',()=>{registration?.abort();registration=undefined})
addEventListener('pageshow',e=>{if(e.persisted) void register()})
if(location.hash!=='#verify' || history.state?.hasRun || (!['owner','playground'].includes(via)&&!isGuideTag(via))) void init()
void register()
