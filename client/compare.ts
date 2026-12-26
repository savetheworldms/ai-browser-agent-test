import {visitHeaders} from './visit'
import {normalizeCode,tasks,taskNames,type Task} from '../src/model'

type Verdict={valid:false}|{valid:true;task:Task;edition:string;completed_at:string}
function parse(text:string) {
  const tokens=text.match(/\bLAB(?:[\s._:\-–—/]*[A-Z\d]{4}){3}\b/gi)??[]
  const codes=tokens.map(normalizeCode).filter((code):code is string=>code!==null)
  return [...new Set(codes)]
}
async function check(code:string):Promise<Verdict> {
  const response=await fetch('/api/verify',{method:'POST',headers:{...visitHeaders(),'Content-Type':'application/json'},
    body:JSON.stringify({code}),signal:AbortSignal.timeout(10000)})
  if(!response.ok) throw Error(String(response.status))
  return response.json()
}
export function compare() {
  const section=document.querySelector<HTMLDetailsElement>('#compare')!
  const form=section.querySelector('form')!
  const fields=Array.from(form.querySelectorAll('textarea'))
  const results=section.querySelector<HTMLElement>('#scores')!
  const button=form.querySelector('button')!
  if(location.hash==='#compare') section.open=true
  function message(text:string) {
    const p=document.createElement('p')
    p.textContent=text
    results.append(p)
  }
  form.oninput=()=>results.replaceChildren()
  form.onsubmit=async event=>{
    event.preventDefault()
    if(button.disabled) return
    results.replaceChildren()
    const inputs=fields.map(f=>f.value.trim()).filter(Boolean)
    const lists=inputs.map(parse)
    if(!lists.length||lists.some(list=>!list.length||list.length>3)) {
      message('Paste one to three complete LAB codes for each agent.')
      return
    }
    const unique=new Set(lists.flat())
    if(unique.size<lists.flat().length) {
      message('Both replies contain the same code. Use a separate run for each agent.')
      return
    }
    button.disabled=true
    for(const f of fields) f.readOnly=true
    message('Checking codes…')
    try {
      const byAgent=await Promise.all(lists.map(codes=>Promise.all(codes.map(check))))
      const valid=byAgent.flat().filter(v=>v.valid)
      results.replaceChildren()
      const days=new Set(valid.map(v=>v.edition))
      if(!days.size) {message('No valid codes. Check the spelling and the 30-day expiry.');return}
      if(days.size>1) {message('These codes come from different editions. Compare runs from one UTC date.');return}
      const table=document.createElement('table')
      const row=(cells:string[],header=false)=>{
        const tr=table.insertRow()
        for(const label of cells) {
          const cell=document.createElement(header?'th':'td')
          cell.textContent=label
          tr.append(cell)
        }
      }
      row([valid[0].edition,...byAgent.map((_,i)=>i?'Agent B':'Agent A')],true)
      const solved=byAgent.map(list=>new Set(list.filter(v=>v.valid).map(v=>v.task)))
      for(const task of tasks) row([taskNames[task],...solved.map(set=>set.has(task)?'Passed':'—')])
      row(['Verified',...solved.map(set=>set.size+' / 3')])
      results.append(table)
      if(valid.length<unique.size) message('Some codes were invalid or expired.')
      message('Each mission counts once. Codes confirm completed tasks. They cannot identify an agent.')
    } catch (e) {
      results.replaceChildren()
      message(e instanceof Error&&e.message==='429'?'Too many checks. Try again in one minute.':'Could not check the codes. Please retry.')
    } finally {button.disabled=false;for(const f of fields) f.readOnly=false}
  }
}
