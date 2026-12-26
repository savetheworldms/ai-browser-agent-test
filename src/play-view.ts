import {isGuideTag,tasks,taskNames,type Task,type Entry} from './model'
import {dailySet,ports,question,services,taskDetails} from './missions'
import {brand,icon,shell} from './pages'
import {illustration} from './play-art'

const descriptions={
  form:'Fill in a shipping label and choose the right delivery options.',
  table:'Filter a table of 12 parcels and add up the matching weights.',
  booking:'Compare six flights, pick the best fare and confirm a mock booking.'
}
const number=(task:Task)=>'0'+(tasks.indexOf(task)+1)
const path=(task:Task)=>'/playground/'+task
const from=(via:Entry)=>'?via='+(via==='unmarked'?'playground':via)
const back=(via:Entry)=>'/?via='+(via==='owner'||isGuideTag(via)?via:'playground')
const copy=(id:string,label:string)=>`<button type="button" class="copy-task" data-copy="${id}">${icon('copy')}${label}</button>`
const dayLabel=(day:string)=>new Date(day+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})
function frame(content:string,day:string,origin:string,local:boolean,via:Entry,task?:Task) {
  const title=task?taskDetails[task].title:'Free browser agent playground'
  const description=task?taskDetails[task].description:'Three free daily tasks for testing AI browser agents. Practice form filling, data extraction and mock flight booking. Check each result with a code.'
  const link=back(via)
  return shell(title+' · Agent High Five',`
<header>${brand.replace('href="/"','href="'+link+'"')}<nav><a href="${link}">High five</a><a class="verify-link" href="${link}#verify">${icon('shield')}Verify a code</a></nav></header>
<main class="lab" data-day="${day}" data-via="${via}" data-task="${task??''}">
${content}
<noscript><p>Reading the data works without scripts. To submit a mission, use a browser with JavaScript enabled.</p></noscript>
</main>
<dialog id="instructions" aria-labelledby="dialog-title">
<button class="close" aria-label="Close">${icon('close')}</button><h2 id="dialog-title">Agent prompt</h2>
<p id="copy-state" role="status"></p><textarea id="prompt-text" rows="8" readonly aria-label="Agent prompt"></textarea>
${local?'<p class="local">Local preview. Only a browser with access to this Mac can open the link.</p>':''}
<button class="primary" id="recopy">${icon('copy')}Copy again</button></dialog>
<footer><span>Agent High Five</span><a href="${link}">High five the cat</a><a href="/privacy">Privacy</a></footer>`,
  `<link rel="canonical" href="${origin}${task?path(task):'/playground'}"><meta name="description" content="${description}"><link rel="stylesheet" href="/play.css"><script defer src="/assets/play.js?v=6"></script>`)
}
export function playground(day:string,origin:string,local:boolean,via:Entry) {
  const tag=from(via)
  return frame(`<section class="lab-intro">
    <div class="edition"><i></i> Daily missions <span>·</span> <time datetime="${day}">${dayLabel(day)} UTC</time></div>
    <h1>Browser agent <em>playground</em></h1>
    <p>Give your agent a mission. Get a code you can verify.</p>
    <p class="safe">Fictional data · No sign-in · No real purchases</p>
  </section>
  <div class="rack">
    ${tasks.map(t=>`<article class="card ${t}">
      <div class="scene"><span class="index">${number(t)}</span>${illustration(t)}<span class="passed" data-done="${t}" hidden>${icon('check')}Passed</span></div>
      <div class="card-body"><span class="skill">${taskDetails[t].skill}</span><h2><a href="${path(t)}${tag}">${taskNames[t]}</a></h2>
      <p>${descriptions[t]}</p>
      <div class="actions"><a class="go" href="${path(t)}${tag}" aria-label="Start ${taskNames[t]}">Start ${icon('arrow')}</a>${copy(t,'Copy prompt')}</div></div>
    </article>`).join('')}
  </div>
  <div class="suite"><div><b id="progress">Test all three skills</b>
    <p>Same tasks for everyone. New data at 00:00 UTC.</p></div>${copy('all','Copy all three tasks')}</div>
  <details id="compare"><summary>Check results or compare two agents</summary>
    <p>Paste a reply with up to three LAB codes per agent. Only the codes leave this browser. Use the same daily edition for both agents.</p>
    <form method="post" autocomplete="off"><div class="pair">
      <label>Agent A<textarea required rows="3" maxlength="8000" spellcheck="false" placeholder="Paste an agent’s reply or codes"></textarea></label>
      <label>Agent B (optional)<textarea rows="3" maxlength="8000" spellcheck="false" placeholder="Paste a second reply to compare"></textarea></label>
    </div><button class="primary">${icon('shield')}Check results</button></form>
    <div id="scores" role="status" aria-live="polite"></div>
  </details>
  <section class="files"><h2>Sample data</h2>
    <a href="/playground/cargo.csv${tag}">Cargo CSV</a><a href="/playground/cargo.json${tag}">Cargo JSON</a>
    <a href="/playground/tasks.json${tag}">Task catalog</a><a href="/llms.txt${tag}">llms.txt</a><a href="/guides${tag}">Field notes</a>
  </section>`,day,origin,local,via)
}
const options=(values:string[])=>values.map(x=>`<option>${x}</option>`).join('')
function panel(task:Task,day:string,via:Entry) {
  const {rows,flights,to}=dailySet(day)
  if(task==='form') return `<h2>Shipping label</h2>
    <label>Parcel ID<input type="text" name="reference" maxlength="9" required placeholder="e.g. LUNA-123" pattern="[a-zA-Z]{3,5}-[0-9]{3}" title="Use 3 to 5 letters, a dash and 3 digits"></label>
    <label>Destination<select name="destination" required><option value="">Select a destination</option>${options(ports)}</select></label>
    <fieldset><legend>Delivery speed</legend><div class="choices">${services.map(speed=>`<label class="inline"><input name="service" type="radio" value="${speed}" required>${speed}</label>`).join('')}</div></fieldset>
    <label class="inline"><input type="checkbox" name="fragile">Fragile handling</label>`
  if(task==='table') return `<div class="manifest-title"><h2>Shipments</h2><div class="files"><a href="/playground/cargo.csv${from(via)}">CSV</a><a href="/playground/cargo.json${from(via)}">JSON</a></div></div>
    <div class="pair"><label>Destination<select id="dest"><option value="">All destinations</option>${options([...new Set(rows.map(r=>r.destination))])}</select></label>
    <label>Status<select id="state"><option value="">All statuses</option>${options(['Ready','Held'])}</select></label></div>
    <table id="cargo" aria-label="Parcel weights"><thead><tr><th>Parcel</th><th>Destination</th><th>Status</th><th>kg</th></tr></thead>
    <tbody>${rows.map(r=>`<tr><td>${r.id}</td><td>${r.destination}</td><td><span class="${r.state}">${r.state}</span></td><td>${r.kg}</td></tr>`).join('')}</tbody></table>
    <p id="empty" hidden>No matches. Try a different filter.</p>
    <div class="pair"><label>Parcel count<input required name="count" type="number" min="0" max="999"></label>
    <label>Total weight (kg)<input required name="weight" type="number" min="0" max="99999"></label></div>`
  return `<div id="selection"><h2>Earth → ${to}</h2><p>All times in UTC. Prices in fictional credits.</p>
    <fieldset class="fares"><legend>Choose a flight</legend>
      ${flights.map(f=>`<label class="fare"><input required type="radio" name="flight" value="${f.flight}"><span><b>${f.flight}</b> · ${f.departure}<small>${f.stops?'1 stop':'Nonstop'} · ${f.seats} ${f.seats===1?"seat":"seats"} left</small></span><strong>${f.price} cr</strong></label>`).join('')}
    </fieldset></div>
    <div id="review" hidden><h2 tabindex="-1">Review flight</h2><p>Earth to ${to} · UTC</p><div id="itinerary"></div>
    <p>Practice only. No ticket will be issued and no payment will be taken.</p><button id="edit" type="button">Change flight</button></div>`
}
const submit={form:'Dispatch mock parcel',table:'Check totals',booking:'Review flight'}
export function exercise(task:Task,day:string,origin:string,local:boolean,via:Entry) {
  const next=tasks[tasks.indexOf(task)+1],home='/playground'+from(via)
  return frame(`<div class="crumb"><a href="${home}">← All missions</a><time datetime="${day}">${dayLabel(day)} UTC</time></div>
  <div class="work ${task}">
    <section class="brief card"><div class="scene">${illustration(task)}</div>
      <div class="card-body"><span class="skill">${number(task)} · ${taskDetails[task].skill}</span><h1>${taskNames[task]}</h1>
      <p id="goal">${question(task,day)}</p>${copy(task,'Copy prompt')}<small>Fictional data. No real orders or payments.</small></div>
    </section>
    <div class="paper">
      <form method="post" id="mission" autocomplete="off">
        ${panel(task,day,via)}
        <p id="feedback" role="status" aria-live="polite"></p>
        <button id="submit" class="primary"><span>${submit[task]}</span> ${icon('arrow')}</button>
      </form>
      <section id="ticket" hidden aria-labelledby="passed-title">
        <span class="stamp">${icon('check')}</span><h2 id="passed-title" tabindex="-1">Mission passed!</h2><p id="attempts"></p>
        <strong id="receipt"></strong><p id="finished"></p>
        <div class="actions"><button type="button" id="copy-code">${icon('copy')}<span>Copy code</span></button><button type="button" id="save">Save JSON</button></div>
        <a class="go" id="next" href="${next?path(next)+from(via):home}">${next?'Next · '+taskNames[next]:'All missions'} ${icon('arrow')}</a>
        <p id="celebrate" hidden>All three missions passed. <a href="${back(via)}">Visit the cat for an optional high five ${icon('arrow')}</a></p>
        <div class="ticket-links"><a href="${back(via)}#verify">Verify a code</a><button type="button" id="again">Try again</button></div>
      </section>
    </div>
  </div>`,day,origin,local,via,task)
}
