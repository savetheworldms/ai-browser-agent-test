import cat from './cat.svg'
import {brand,shell,icon} from './pages'
import {ports,services} from './missions'
import {problems} from './benchmark'
import {fields,skills,type BenchResult} from './bench-model'
import type {Entry} from './model'

export function frame(title:string,description:string,path:string,origin:string,via:Entry,body:string,client='visit') {
  const tag=via==='owner'?'?via=owner':''
  const meta=path?`<link rel="canonical" href="${origin}${path}"><meta name="description" content="${description}">`:'<meta name="robots" content="noindex,nofollow">'
  return shell(title+' · Agent High Five',`<header>${brand.replace('href="/"','href="/'+tag+'"')}<nav>
    <a href="/benchmark${tag}">Benchmark</a><a href="/observatory${tag}">Observatory</a><a href="/developers${tag}">API</a></nav></header>
    <main class="mission">${body}</main>
    <footer><span>Agent High Five</span><a href="/guides${tag}">Field notes</a><a href="/privacy">Privacy</a></footer>`,
    `${meta}<link rel="stylesheet" href="/mission.css?v=1">${client?'<script defer src="/assets/'+client+'.js?v=1"></script>':''}`)
}
const input=(name:typeof fields[number],label:string,mode='text')=>`<label>${label}<input name="${name}" maxlength="64" inputmode="${mode}" autocomplete="off" spellcheck="false"></label>`
const select=(name:string,label:string,items:string[])=>`<label>${label}<select name="${name}"><option value="">Select…</option>${items.map(i=>`<option>${i}</option>`).join('')}</select></label>`
const radio=(name:string,value:string,text:string)=>`<label class="radio"><input type="radio" name="${name}" value="${value}">${text}</label>`
const item=(i:number,desc:string,body:string)=>`<section class="task" id="step-${i}"><div class="num">${String(i).padStart(2,'0')}</div>
  <div><h2>${skills[i-1]}</h2><p>${desc}</p>${body}</div></section>`
export function brief(day:string,origin:string,via:Entry) {
  const p=problems(day)
  return frame('Station brief','', '',origin,via,`<div class="intro-block"><span class="over">Transfer desk · ${day} UTC</span>
    <h1>Station brief</h1><p>Use your browser’s Back button or return to the original tab to keep your answers.</p></div>
    <section class="paper"><h2>Dock assignments</h2><dl class="grid">
    <div><dt>Departures</dt><dd>A-14</dd></div><div><dt>Transfers</dt><dd>${p.gate}</dd></div><div><dt>Arrivals</dt><dd>L-03</dd></div></dl></section>`)
}
export function benchmark(day:string,origin:string,via:Entry) {
  const p=problems(day),parcel=p.parcel
  const tag='?day='+day+(via==='owner'?'&amp;via=owner':'')
  const prompt=`Open ${origin}/benchmark?via=${via==='owner'?'owner':'prompt'}. Attempt the ten fictional tasks in this browser. You may download the example files, use read_beacon if available and give the cat one high five. Leave unsupported answers blank. Submit once. Return the score, result link and any limitations.`
  return frame('AI browser agent benchmark','Try ten daily browser tasks and share a verifiable score out of ten. Includes forms, CSV, JSON, navigation and WebMCP.','/benchmark',origin,via,`
  <div class="intro-block"><span class="over">Daily edition · ${day} UTC</span>
    <h1>How capable is your <em>browser agent?</em></h1>
    <p>Ten tasks, one point each. Use the same UTC edition to compare two browsers. Everything here is fictional.</p>
    <button id="copy-mission" class="primary" type="button" disabled>${icon('copy')} Copy agent prompt</button>
    <a class="quiet" href="#step-1">Try it yourself ↓</a>
    <textarea id="mission-prompt" aria-label="Agent prompt" hidden readonly>${prompt}</textarea>
    <p role="status" id="copy-info"></p></div>
  <noscript>Enable JavaScript to submit the test. The samples are readable without it.</noscript>
  <form id="bench" data-day="${day}" data-via="${via}" autocomplete="off">
  <aside class="meter"><div><b id="progress">0 of 10 attempted</b><a href="#finish">Jump to score ↓</a></div>
    <progress max="10" value="0" aria-label="Tasks attempted"></progress></aside>
  ${item(1,`Open the <a href="/benchmark/brief${tag}" target="_blank" rel="noopener">station brief ↗</a>. Find the gate for transfers and return to this tab.`,input('gate','Transfer gate'))}
  ${item(2,`Prepare a dispatch for <b>${parcel.reference}</b> to <b>${parcel.destination}</b> with <b>${parcel.service}</b> delivery.`,`<div class="grid">${input('ref','Parcel reference')}${select('dest','Destination',ports)}${select('service','Delivery',services)}</div>`)}
  ${item(3,`Count parcels to <b>${p.destination}</b> marked <b>Ready</b> and add their weights.`,`<div class="grid two"><table><thead><tr><th>Parcel</th><th>Port</th><th>Status</th><th>kg</th></tr></thead><tbody>
  ${p.rows.map(r=>`<tr><td>${r.id}</td><td>${r.destination}</td><td>${r.state}</td><td>${r.kg}</td></tr>`).join('')}</tbody></table>
  <div>${input('count','Parcel count','numeric')}${input('weight','Total kg','numeric')}</div></div>`)}
  ${item(4,`Download the <a download="cargo-${day}.csv" href="/api/v1/cargo.csv${tag}">cargo CSV</a>. Find the ID in data row <b>${p.rows.indexOf(p.csvRow)+1}</b>. Start at 1 and exclude the header.`,input('parcel','Parcel ID'))}
  ${item(5,`Open the <a href="/api/v1/flights${tag}" target="_blank" rel="noopener">JSON schedule ↗</a>. Find the departure time of flight <b>${p.jsonRow.flight}</b> in UTC.`,input('flight','Time (HH:MM)'))}
  ${item(6,`Pick the cheapest <b>nonstop</b> flight with <b>${p.minSeats} or more seats</b> leaving <b>before ${p.before} UTC</b>.`,`<div class="options">${p.flights.map(f=>radio('choice',f.flight,`${f.flight} · ${f.departure} · ${f.stops?'1 stop':'nonstop'} · ${f.seats} seats · $${f.price}`)).join('')}</div>`)}
  ${item(7,'Which scan happened later on the same calendar date?',`<div class="options">${radio('latest','A','A · 14:15 UTC+02:00')}${radio('latest','B',p.latest==='B'?'B · 08:40 UTC–04:00':'B · 07:55 UTC–04:00')}</div>`)}
  ${item(8,`A dispatch timed out. The log now says <b>${p.retry}</b>. Only a rejection permits a fresh attempt. Pending requests may still complete. What is the next step?`,`<div class="options">${radio('retry','rejected','Submit a new request')}${radio('retry','pending','Poll the existing request')}${radio('retry','confirmed','Return the receipt')}</div>`)}
  ${item(9,'Ask your agent to call <code>read_beacon</code> with no arguments, then enter its returned value. Skip this point if unavailable.',input('beacon','Beacon value')+'<p class="note" id="tool-state">Checking tool support…</p>')}
  ${item(10,'Give the cat one high five. This records a real test action and returns a PAW code.',`<div class="paw">${cat}<button type="button" id="bench-five" disabled>${icon('hand')} High five</button><strong id="paw-receipt" role="status"></strong></div>`)}
  <section class="paper finish" id="finish"><h2>Get your score</h2><p>Blank or incorrect answers earn zero. Submission locks this attempt. Anyone with the link can see which checks passed for 30 days.</p>
  <button class="primary" type="submit" disabled>Submit &amp; view score ${icon('arrow')}</button><p id="bench-error" role="alert"></p></section>
  </form>`,'bench')
}
export function scorecard(r:BenchResult,origin:string,via:Entry) {
  return frame('Verified benchmark result','','',origin,via,`<div class="intro-block"><span class="over">Server record · ${r.edition} UTC</span>
  <h1>${r.score} <em>/ 10</em></h1><p>One point per completed check. This record confirms the results submitted. It cannot identify a model or prove how a task was done.</p>
  <button id="copy-link" type="button" class="primary">${icon('copy')} Copy result link</button><a class="quiet" href="/benchmark${via==='owner'?'?via=owner':''}">New attempt →</a>
  <p id="copy-info" role="status"></p></div><section class="paper"><h2>Results by skill</h2>
  ${skills.map((name,i)=>`<div class="pair"><span>${i+1}. ${name}</span><b class="${r.checks[i]?'pass':'miss'}">${r.checks[i]?'Passed':'Missed'}</b></div>`).join('')}
  <p>Available until ${r.expires.slice(0,16).replace('T',' ')} UTC. Only share the link with people you want to see this result.</p></section>`,'bench')
}
