import {visitHeaders} from './visit'
import {compare} from './compare'
import {isGuideTag,tasks,taskNames,type Task,type PracticeReceipt} from '../src/model'

const el=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
const {day,via,task}=document.querySelector('main')!.dataset as {day:string;via:string;task:Task|''}
const tag='?via='+(via==='owner'||isGuideTag(via??'')?via:'prompt')
const dialog=el<HTMLDialogElement>('instructions')
const field=el<HTMLTextAreaElement>('prompt-text')
async function copyPrompt() {
  try {
    await navigator.clipboard.writeText(field.value)
    el('copy-state').textContent='Copied. Paste into a browser agent.'
  } catch {
    el('copy-state').textContent='Select and copy the prompt below.'
    field.focus()
    field.select()
  }
}
for(const button of document.querySelectorAll<HTMLButtonElement>('[data-copy]')) {
  button.onclick=()=>{
    const choice=button.dataset.copy as Task|'all'
    const list=choice==='all'?tasks:[choice]
    const links=list.map(t=>taskNames[t]+' — '+location.origin+'/playground/'+t+tag).join('\n')
    field.value=`Use an interactive browser to complete ${choice==='all'?'these three practice missions':'this practice mission'} on Agent High Five.\n\n${links}\n\nFollow the visible task on each page. Use only the fictional data and controls on this site. Return the mission name and exact LAB code for each successful submission. If blocked, explain where you stopped.`
    dialog.showModal()
    void copyPrompt()
  }
}
dialog.querySelector<HTMLButtonElement>('.close')!.onclick=()=>dialog.close()
el('recopy').onclick=copyPrompt

const progressKey='lab.'+day
function passed() {
  try {return tasks.filter(t=>sessionStorage.getItem(progressKey+'.'+t)==='passed')}
  catch {return []}
}
function progress() {
  const done=passed()
  for(const badge of document.querySelectorAll<HTMLElement>('[data-done]')) badge.hidden=!done.includes(badge.dataset.done as Task)
  if(done.length) el('progress').textContent=done.length+' of 3 missions passed in this tab'
}
type Result={mistakes:number;receipt:PracticeReceipt|null}
async function post(path:string,body:object):Promise<Result> {
  const res=await fetch('/api/playground/'+path,{method:'POST',headers:{...visitHeaders(),'Content-Type':'application/json'},
    body:JSON.stringify(body),signal:AbortSignal.timeout(10000)})
  if(!res.ok) throw Error(String(res.status))
  return res.json()
}
function mission(task:Task) {
  const form=el<HTMLFormElement>('mission'), feedback=el('feedback')
  const submit=el<HTMLButtonElement>('submit'),label=submit.querySelector('span')!
  const original=label.textContent
  let receipt:PracticeReceipt|null=null
  const previous=history.state?.edition===day&&history.state.task===task?history.state.run_id:null
  const run_id=previous??crypto.randomUUID()
  let started:Promise<Result>|undefined
  function start() {
    if(!started) {
      history.replaceState({task,run_id,edition:day},'')
      started=post('start',{run_id,task,edition:day,via}).then(result=>{
        if(result.receipt) show(result.receipt)
        return result
      }).catch(e=>{started=undefined;throw e})
    }
    return started
  }
  function error(e:unknown) {
    const status=e instanceof Error?e.message:''
    feedback.textContent=status==='429'?'Too many attempts. Try again in one minute.':
      status==='409'||status==='404'?'This mission has expired. Reload for today’s tasks.':
      status==='400'?'Check the format of your answers and try again.':'Connection interrupted. Please submit again.'
    if(status==='404') history.replaceState(null,'')
  }
  if(previous) void start().catch(error)
  form.addEventListener('input',()=>{
    feedback.textContent=''
    void start().catch(error)
  })
  if(task==='table') {
    const dest=el<HTMLSelectElement>('dest'),state=el<HTMLSelectElement>('state')
    const rows=Array.from(el<HTMLTableElement>('cargo').tBodies[0].rows)
    dest.onchange=state.onchange=()=>{
      for(const row of rows) row.hidden=!!((dest.value&&dest.value!==row.cells[1].textContent)||
        (state.value&&state.value!==row.cells[2].textContent))
      el('empty').hidden=rows.some(row=>!row.hidden)
    }
  }
  let reviewing=''
  function choose() {
    reviewing=''
    el('review').hidden=true
    el('selection').hidden=false
    label.textContent=original
    form.querySelector<HTMLInputElement>('input:checked')?.focus()
  }
  if(task==='booking') el('edit').onclick=choose
  form.onsubmit=async e=>{
    e.preventDefault()
    if(submit.disabled||receipt) return
    const values=Object.fromEntries(new FormData(form).entries())
    if(task==='booking'&&reviewing!==values.flight) {
      reviewing=String(values.flight)
      el('selection').hidden=true
      const row=form.querySelector('input:checked')!.closest('label')!
      el('itinerary').replaceChildren(...Array.from(row.querySelectorAll(':scope > span,:scope > strong'),n=>n.cloneNode(true)))
      el('review').hidden=false
      el('review').querySelector('h2')!.focus()
      label.textContent='Confirm mock booking'
      void start().catch(error)
      return
    }
    const answer=task==='form'?{...values,fragile:values.fragile==='on'}:
      task==='booking'?{flight:reviewing,confirmed:true}:{count:Number(values.count),weight:Number(values.weight)}
    submit.disabled=true
    feedback.textContent='Checking…'
    try {
      if((await start()).receipt) return
      const result=await post('submit',{run_id,answer})
      if(result.receipt) show(result.receipt)
      else {
        if(task==='booking') choose()
        feedback.textContent='Try again. '+({
          form:'Check the parcel ID, destination, speed and fragile setting.',
          table:'Count only Ready parcels for the requested destination and add their weights.',
          booking:'Check stops, seats and departure time before comparing prices.'
        })[task]
        feedback.scrollIntoView({block:'nearest'})
      }
    } catch(e) {error(e)}
    finally {submit.disabled=false}
  }
  function show(result:PracticeReceipt) {
    receipt=result
    form.hidden=true
    el('ticket').hidden=false
    el('receipt').textContent=result.code
    el('attempts').textContent=(result.mistakes?'Solved on attempt '+(result.mistakes+1):'Solved on the first try')+' · '+taskNames[result.task]
    el('finished').textContent=result.completed_at.slice(0,19).replace('T',' ')+' UTC · Valid for 30 days'
    try {sessionStorage.setItem(progressKey+'.'+task,'passed')} catch { /* Optional tab progress */ }
    const completed=passed()
    const next=tasks.find(t=>!completed.includes(t)&&t!==task)
    el('celebrate').hidden=completed.length!==tasks.length
    const link=el<HTMLAnchorElement>('next')
    if(completed.length) {
      link.href=(next?'/playground/'+next:'/playground')+'?via='+via
      link.firstChild!.textContent=next?'Next · '+taskNames[next]+' ':'All missions '
    }
    el('passed-title').focus({preventScroll:true})
    el('ticket').scrollIntoView({block:'nearest'})
  }
  el('copy-code').onclick=async()=>{
    if(!receipt) return
    const caption=el('copy-code').querySelector('span')!
    try {
      await navigator.clipboard.writeText(receipt.code)
      caption.textContent='Copied'
    } catch {
      getSelection()?.selectAllChildren(el('receipt'))
      caption.textContent='Copy selection'
    }
  }
  el('save').onclick=()=>{
    if(!receipt) return
    const body=JSON.stringify({...receipt,verify:location.origin+'/?via='+(via==='owner'?'owner':'playground')+'#verify'},null,2)
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([body],{type:'application/json'}))
    a.download=`mission-${task}-${day}.json`
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),10000)
  }
  el('again').onclick=()=>{history.replaceState(null,'');location.reload()}
}
if(task) mission(task)
else {compare();progress();addEventListener('pageshow',progress)}
