import {translator,sourceLabel,type Language} from './analytics-language'
import {guideTags,publicationTags,publishChannels} from './model'
import cat from './cat.svg'

const paths = {
  hand:'<path d="M7.5 12V5a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-6a1.5 1.5 0 0 1 3 0v7-4a1.5 1.5 0 0 1 3 0v8a7 7 0 0 1-7 7h-1c-2.8 0-4.4-1.6-6-4L2 12.5c-1-2 1.5-3.5 3-2L7.5 13Z"/>',
  copy:'<rect x="8" y="8" width="13" height="13" rx="3"/><path d="M15 5V4Q15 2 13 2H5Q2 2 2 5V13Q2 15 5 15"/>',
  shield:'<path d="M12 2 21 5v6q0 7-9 11Q3 18 3 11V5Z"/><path d="m8 12 3 3 5-6"/>',
  check:'<path d="m4 12 5 5L20 6"/>',
  arrow:'<path d="M4 12h16m-7-7 7 7-7 7"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>'
}
export function icon(name:keyof typeof paths) {
  return `<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${paths[name]}</svg>`
}
export const brand='<a class="brand" href="/"><img src="/favicon.svg" height="38" width="38" alt="">Agent High Five</a>'
export function shell(title:string,body:string,extra='',lang='en') {
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title><link rel="icon" href="/favicon.svg"><link rel="stylesheet" href="/style.css?v=4">${extra}</head><body>${body}</body></html>`
}
const footer=`<footer><span>Agent High Five</span><a href="/#how">How it works</a><a href="/privacy">Privacy</a></footer>`
export function home(origin:string,local:boolean,owner=false,token='') {
  const verify=/^[A-Za-z0-9_-]{20,128}$/.test(token)?`<meta name="google-site-verification" content="${token}">`:''
  return shell('AI Browser Agent Test — High Five a Cat',`
<header>${owner?brand.replace('href="/"','href="/?via=owner"'):brand}<nav><a href="#how">How it works</a><a class="lab-nav" href="/benchmark?via=${owner?'owner':'home'}">Benchmark</a><a class="lab-nav" href="/guides?via=${owner?'owner':'home'}">Field notes</a><a class="lab-nav" href="/playground?via=${owner?'owner':'home'}">Playground</a><a class="verify-link" href="#verify">${icon('shield')}Verify a code</a></nav></header>
<main data-origin="${origin}" data-local="${local}">
<section class="hero">
<h1>Can your AI agent <br><span>high-five</span> a cat?</h1>
<p class="intro">Give the cat a high five to get a fresh code. <span>Anyone with the code can check it here.</span></p>
${cat}
<div id="start">
<div class="buttons"><button id="five" class="primary" disabled>${icon('hand')}<span>High five</span></button>
<button id="prompt" disabled>${icon('copy')}<span>Copy test prompt</span></button></div>
<p class="hint">No login. No purchase. One action per test.</p>
<a class="more-tasks" href="/playground?via=${owner?'owner':'home'}">Daily missions</a> <a class="more-tasks" href="/benchmark?via=${owner?'owner':'home'}">10-skill benchmark ${icon('arrow')}</a>
<noscript><p>This test needs an interactive browser with JavaScript enabled.</p></noscript>
</div>
<div id="status" role="status" aria-live="polite"></div>
<div id="result" hidden><div class="buttons"><button id="copy-code" class="primary">${icon('copy')}<span>Copy code</span></button><button id="reset">Start a new test</button></div></div>
</section>
<section class="verify-wrap" id="verify" aria-labelledby="verify-title">
<div class="verify-card">
<span class="seal">${icon('shield')}</span>
<div><h2 id="verify-title">Verify a code</h2><p>Paste the code your agent brought back.</p></div>
<form id="checker"><label for="code">Confirmation code</label>
<div class="fields"><input id="code" placeholder="PAW-XXXX-XXXX-XXXX" aria-describedby="format" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="80" required>
<button class="primary" disabled>Verify code ${icon('arrow')}</button></div>
<small id="format">Look for PAW or LAB followed by 12 letters and numbers. Codes expire in 30 days.</small>
<div id="verdict" role="status" aria-live="polite"></div>
</form>
</div></section>
<section class="how" id="how">
<h2>How it works</h2><p>Can my AI agent click a button and return a confirmation code?</p>
<ol><li><b>Copy the prompt</b><p>Paste it into a browser agent. Opening this page alone never creates a code.</p></li>
<li><b>Give a high five</b><p>Your agent presses the button or uses the WebMCP tool. The server records one action and issues a fresh code.</p></li>
<li><b>Check the result</b><p>Enter the returned code here, even on another device. You’ll see the time and reported method of the action.</p></li></ol>
<p class="note-link"><a href="/benchmark?via=${owner?'owner':'home'}">Try ten skills and get a shareable score ${icon('arrow')}</a></p>
<p class="note-link"><a href="/observatory${owner?'?via=owner':''}">Observatory</a> · <a href="/developers${owner?'?via=owner':''}">Public API</a> · <a href="/guides?via=${owner?'owner':'home'}">Explore four browser agent field notes ${icon('arrow')}</a></p>
</section></main>
<dialog id="instructions" aria-labelledby="dialog-title">
<button class="close" aria-label="Close">${icon('close')}</button><h2 id="dialog-title">Test prompt</h2>
<p id="copy-state" role="status"></p><textarea id="prompt-text" rows="6" readonly aria-label="Test prompt"></textarea>
${local?'<p class="local">Local test only. Your agent needs access to this computer’s local server. A cloud browser usually cannot reach it.</p>':''}
<button class="primary" id="recopy">${icon('copy')}<span>Copy again</span></button></dialog>
${footer}`,`${verify}<link rel="canonical" href="${origin}/"><meta name="description" content="Test your AI browser agent for free. Ask it to high-five a space cat and return a fresh confirmation code you can verify. No account required."><script defer src="/assets/app.js?v=7"></script>`)
}

export function privacy() {
  return shell('Privacy — Agent High Five',`<header>${brand}</header><main class="prose"><h1>Privacy</h1>
<p>We measure whether visitors can complete a browser test and bring back a code. We count requests by hour, resource, source label and client category. This includes requests to robots.txt and the sitemap. We also record short activity histories for the test, guides and playground, unless the request includes DNT or Global Privacy Control. In that case the basic counters and test records still work.</p>
<h2>How activity is grouped</h2>
<p>A random ID in session storage links pages and actions in this tab until 30 minutes of inactivity. The server records a broad network category or a recognized provider (based on Cloudflare’s network organization), a browser family, navigation category, allowlisted campaign and link labels, a publication number, event times, the name of the requested public resource, the country of the network when available, a source label and a broad referrer or a known site name. Without JavaScript, requests usually appear separately. We record whether JavaScript ran, whether scrolling, pointer or keyboard activity occurred, whether the page stayed visible for five seconds, touch and form activity, rough timing, the browser automation flag, and WebMCP availability, registration and use. For the first two minutes, a separate random ticket in local resource paths lets us note requests for the main stylesheet, logo and script even when JavaScript does not run. It is specific to one page load. We compare request timing with other visits and publication times to highlight bursts. These patterns cannot prove who made a request. We never collect keystrokes or pointer coordinates. These signals can be misleading. The private dashboard derives confidence and activity labels from saved events, including older visits. A missing signal stays unavailable. No network or browser label alone confirms an agent.</p>
<p>For supported services we check network ranges and signed requests against official directories. To prevent counting the same signature twice, we hold a digest until expiry and remove expired entries daily. No signature headers are retained.</p>
<h2>What happens during a test?</h2>
<p>This tab keeps a random test ID in its navigation history. The server stores that ID, the start time, broad referral categories and client type. A copied prompt contains a random invitation ID that can link several tests to one invitation. There are no tracking cookies, permanent device IDs or advertising pixels.</p>
<p>Giving a high five records a code, time, reported method, client category, provider if known and how we classified it. We briefly use browser headers and network addresses to limit requests and check whether an action came from a supported agent browser. Our application does not store raw IPs, browser headers, full referral URLs or conversations.</p>
<h2>Playground</h2><p>We count requests for articles, example files and practice pages. Links can carry a short source label for a guide or its GitHub edition. These labels do not identify individual readers. A mission starts when you first edit or submit its form. We keep its random ID, date, task, entry category, start time, number of mistakes and completion details. The application checks your answers without saving the submitted values. Use only the fictional data shown. This tab can remember which missions you passed today.</p>
<h2>Benchmark and public statistics</h2><p>The benchmark stores a random attempt ID, edition, source label, timing, a random beacon if requested, and pass or miss for each check. Submitted answers are graded without being retained. Results expire after 30 days. Anyone with a result link can see the score and checks. Do not share links you want to keep private. The observatory publishes seven complete UTC days of grouped counts, excluding marked owner tests. Small counts are suppressed there.</p>
<p>The open dashboard shows site-wide counts for the last 1, 7, 14 or 30 days, including small totals. It shows visits by broad client type and counts of actions, excluding tests marked as owner activity. Individual activity histories, locations, referrals and codes stay out of this overview. Viewing either dashboard or its statistics endpoint does not add visit events.</p>
<h2>Who can see the result?</h2><p>Anyone with a valid code can see its time and reported method, or the mission name and edition for a playground code. When you compare replies, your browser sends only the extracted LAB codes for verification. We record when a code is first verified. The private dashboard shows activity and the last four characters of codes. An action does not identify a person or prove who pressed the button.</p>
<h2>Retention</h2><p>Codes expire 30 days after the action. We delete expired test records, old invitations, activity histories and page counts older than 30 days in a daily cleanup. Unfinished tests expire 30 days after they start. When hosted on Cloudflare, the provider also processes traffic to operate the service.</p>
<a href="/">Back to the test</a></main>${footer}`)
}
export function admin(lang:Language='en') {
  const tr=translator(lang)
  return shell(tr('Statistics','Статистика')+' · Agent High Five',`<header>${brand}<div class="tools" id="guest-tools"><a href="${tr('/admin?lang=ru','/admin')}" hreflang="${tr('ru','en')}" lang="${tr('ru','en')}" aria-label="${tr('Русский','English')}">${tr('RU','EN')}</a><button id="owner-login" aria-controls="login" aria-expanded="false">${tr('Owner sign-in','Вход владельца')}</button></div><button id="exit" hidden>${tr('Sign out','Выйти')}</button></header>
<main class="dashboard">
<form id="login" class="panel" hidden><label for="token">${tr('Owner token','Токен владельца')}</label>
<input id="token" autocomplete="off" type="password" required><button class="primary">${tr('Sign in','Войти')}</button></form>
<p id="error" role="alert"></p>
<div id="overview">
<div class="line"><h1>${tr('Statistics','Статистика')}</h1><div class="tools">
<select id="overview-days" aria-label="${tr('Time range','Период статистики')}"><option value="1">${tr('Last 24 hours','За 24 часа')}</option><option value="7" selected>${tr('Last 7 days','За 7 дней')}</option><option value="14">${tr('Last 14 days','За 14 дней')}</option><option value="30">${tr('Last 30 days','За 30 дней')}</option></select>
<button id="overview-reload">${tr('Refresh','Обновить')}</button></div></div>
<p id="overview-status" role="status">${tr('Loading statistics…','Загружаем сводку…')}</p>
<div id="overview-content" hidden>
<section class="scoreboard" aria-label="${tr('Totals for this period','Итоги за период')}">
<div class="metrics" id="overview-totals"></div>${cat}
</section>
<div class="overview-grid">
<section class="panel"><div class="line"><h2>${tr('Who visited','Кто приходил')}</h2><span id="overview-visits"></span></div>
<div id="overview-types"></div>
<p>${tr('One visitor can make several visits. We flag possible agents based on the client name or a WebMCP call.','Один посетитель может оставить несколько визитов. Возможного агента определяем по имени клиента или вызову WebMCP.')}</p></section>
<section class="panel"><h2>${tr('What visitors did','Что делали')}</h2>
<div id="overview-actions"></div>
<p>${tr('A new test usually loads automatically when the page opens. No click is required. We verify the source of each high five before crediting an agent.','Новый тест обычно загружается автоматически при открытии страницы. Нажимать кнопку для этого не нужно. Чтобы засчитать хай-файв агенту, проверяем источник действия.')}</p></section>
</div></div>
<p class="overview-note">${icon('shield')}<span>${tr('These totals are public and exclude tests marked as owner activity. Only the owner can see individual visits.','Сводка доступна всем. Тесты с меткой владельца исключены. Подробности визитов доступны владельцу после входа.')}</span></p>
</div>
<div id="data" hidden>
<div class="line"><h1>${tr('Test analytics','Статистика тестов')}</h1><div class="tools"><span id="time"></span><button id="reload">${tr('Refresh','Обновить')}</button></div></div>
<div class="line toolbar"><label>${tr('Period','Период')}<select id="days"><option value="1">${tr('24 hours','24 часа')}</option><option value="7">${tr('7 days','7 дней')}</option><option value="14">${tr('14 days','14 дней')}</option><option value="30">${tr('30 days','30 дней')}</option></select></label>
<label>${tr('Source','Вход')}<select id="via"><option value="">${tr('All sources','Все источники')}</option><option value="github">GitHub</option><option value="prompt">${tr('Prompt','Промпт')}</option><option value="unmarked">${tr('Untagged','Без метки')}</option><option value="playground">${tr('Playground','Тренажёр')}</option><option value="benchmark">${tr('Benchmark','Бенчмарк')}</option><option value="community">Browser Use</option><option value="catalogue">LeanMCP</option><option value="release">${tr('GitHub release','Релиз GitHub')}</option>${[...publicationTags,...guideTags].map(t=>`<option value="${t}">${sourceLabel(t,lang)}</option>`).join('')}<option value="owner">${tr('Owner','Владелец')}</option></select></label>
<label><input type="checkbox" id="owner"> ${tr('Include my tests','Свои тесты')}</label>
<label><input type="checkbox" id="auto" checked> ${tr('Refresh every 15 seconds','Каждые 15 с')}</label></div>
<section class="panel target" id="target"></section>
<p id="period"></p>
<section class="panel activity">
<div class="line"><h2>${tr('Visitors and sources','Кто приходил и откуда')}</h2><button id="all-visits" type="button">${tr('All categories','Все категории')}</button></div>
<div class="line"><p id="coverage"></p><div class="tools" id="paging" hidden><button type="button" id="newer">${tr('Newer','Новее')}</button><button type="button" id="older">${tr('Older','Раньше')}</button></div></div>
<div id="classes" class="classes"></div>
<p id="reassessed"></p>
<p>${tr('Confidence refers to the client type. A network or link tag alone cannot identify a visitor. One client can make several visits.','Уверенность относится к типу клиента. Сеть и метка ссылки сами по себе не подтверждают личность. Один клиент может оставить несколько визитов.')}</p>
<details><summary>${tr('Networks and browsers','Сети и браузеры')}</summary><div id="networks" class="scroll"></div></details>
<details><summary>${tr('Sources and outcomes','Источники и результаты')}</summary><div id="origins" class="scroll"></div></details>
<details><summary>${tr('Server signals for the full period','Исходные сигналы сервера за весь период')}</summary><p>${tr('All recorded events before filtering by client type or tag. The total includes starts, submissions, invitations and code checks.','Все записанные события до фильтрации визитов по типу и метке. Столбец «Всего» включает запуски, ответы, приглашения и проверки кодов.')}</p><div id="signals" class="scroll"></div></details>
<details id="link-builder"><summary>${tr('Create a tagged link','Ссылка для публикации')}</summary>
<p>${tr('Choose a channel and an unused number from 1 to 999. Use one number per post. All readers of the post share the tag.','Выберите канал и свободный номер от 1 до 999. Используйте один номер для одной публикации. Метка общая для всех её читателей.')}</p>
<div class="tools"><label>${tr('Channel','Канал')}<select id="link-via">${publishChannels.map(t=>`<option value="${t}">${sourceLabel(t,lang)}</option>`).join('')}</select></label>
<label>${tr('Page','Страница')}<select id="link-page"><option value="/benchmark">${tr('Benchmark','Бенчмарк')}</option><option value="/">${tr('Cat','Кот')}</option><option value="/playground">${tr('Playground','Тренажёр')}</option><option value="/developers">API</option><option value="/guides">${tr('Guides','Статьи')}</option></select></label>
<label>${tr('Post number','Номер')}<input id="link-post" type="number" min="1" max="999" required value="1"></label></div>
<div class="tools share-row"><input aria-label="${tr('Tagged link','Ссылка на публикацию')}" id="link-url" readonly><button type="button" id="link-copy">${tr('Copy','Скопировать')}</button></div><p id="link-status" role="status"></p>
<div class="pub-controls"><h3>${tr('Log a post','Отметка в журнале')}</h3>
<p>${tr('Enter the time you published or edited the link. Leave the field blank for the current time. Only the owner can see this log.','Укажите момент публикации или правки этой ссылки. Пустое поле означает текущее время. Запись видна только в панели.')}</p>
<div class="tools"><label>${tr('Event','Событие')}<select id="pub-change"><option value="published">${tr('Published','Публикация')}</option><option value="edited">${tr('Edited','Обновление')}</option></select></label>
<label>${tr('Time (UTC)','Время UTC')}<input type="datetime-local" step="1" id="pub-date"></label>
<button type="button" id="pub-save">${tr('Save to log','Записать в журнал')}</button></div><p role="status" id="pub-status"></p></div></details>
<details><summary>${tr('How we verify sources','Как проверяем источники')}</summary>
<p>${tr('For past visits, we use only recorded events. We group networks by provider type and browsers by their reported family. Sec-Fetch-Site can indicate an external visit even without a referrer. We show post tags, UTM labels and referrers separately.','Для старых визитов используем только сохранённые события. Сеть определяем по категории оператора, браузер — по заявленному семейству. Внешний переход без адреса распознаём по Sec-Fetch-Site. Метка публикации, UTM и реферер показываются отдельно.')}</p><p>${tr('For Claude, we check the client name and network against SAIL. For ChatGPT, we check the signature, expiry, method and path. A crawler or fetcher name remains unverified without a network match. Scrolling and input with a pause can suggest human activity.','Для Claude сверяем название клиента и адрес сети по SAIL. Для ChatGPT проверяем подпись, срок, метод и путь. Заголовок краулера или загрузчика без совпадения сети остаётся заявлением. Прокрутка и ввод с паузой лишь указывают на возможное участие человека.')}</p>
<div id="directory-list" class="scroll"></div></details>
</section>
<section class="panel pulse">
<div class="line"><h2>${tr('Request bursts and posts','Серии запросов и публикации')}</h2><label>${tr('Filter journeys','В маршрутах')}<select id="signal-filter">
<option value="">${tr('All visits','Все визиты')}</option><option value="burst">${tr('Simultaneous requests','Синхронные запросы')}</option><option value="after">${tr('After a post','После публикации')}</option>
<option value="observed">${tr('New link','Новая ссылка')}</option><option value="assets">${tr('Assets without a JS signal','Ресурсы без сигнала JS')}</option><option value="bare">${tr('HTML only','Только HTML')}</option>
<option value="legacy">${tr('Before asset tracking','До измерения ресурсов')}</option></select></label></div>
<div class="metrics" id="pulse-stats"></div>
<p>${tr('A burst means at least three visits to the same link within 500 ms or two within 50 ms. A spike means at least three visits within a minute of a new or edited link. Groups can overlap. Timing alone cannot establish the source.','Серия — от трёх визитов к одной ссылке за 500 мс или два за 50 мс. Всплеск — от трёх визитов за минуту после появления или изменения ссылки. Группы могут пересекаться. Совпадение по времени не доказывает источник.')}</p>
<div id="pulse-table" class="scroll"></div>
<details><summary>${tr('Post log','Журнал публикаций')}</summary><p>${tr('For a numbered link without a log entry, we use the first request within the retention period. You can enter the exact time under “Create a tagged link”.','Для новой нумерованной ссылки без записи за ориентир берём первое наблюдение в пределах срока хранения. Точное время можно добавить в разделе «Ссылка для публикации».')}</p><div id="pub-log" class="scroll"></div></details>
<details><summary>${tr('Page loads','Как загружалась страница')}</summary><div id="load-table" class="scroll"></div>
<p>${tr('For the first two minutes we count requests for the main stylesheet, logo and script. We track script requests and execution separately. The table marks missing measurements.','За первые две минуты учитываем запросы основного стиля, логотипа и скрипта. Загрузка скрипта и сигнал о его запуске учитываются отдельно. Когда измерение отсутствует, это видно в таблице.')}</p></details>
</section>
<section class="panel candidates">
<div class="line"><h2>${tr('Potential AI agents','Возможные AI-агенты')}</h2><label>${tr('Show','Показать')}<select id="candidate-type">
<option value="">${tr('All signals','Все сигналы')}</option><option value="confirmed">${tr('Verified','Подтверждённые')}</option><option value="possible">${tr('Possible','Возможные')}</option><option value="automation">${tr('Automation with an action','Автоматизация с действием')}</option></select></label></div>
<p id="candidate-count"></p><p>${tr('A reported client name or WebMCP call can indicate a possible agent. We show automation that performed an action separately. Network and click speed alone do not affect selection.','Возможного агента отмечаем по заявленному имени или вызову WebMCP. Отдельно показываем автоматизацию, которая выполнила действие. Сеть и скорость клика сами по себе не влияют на отбор.')}</p>
<div id="candidates" class="visits-list"></div></section>
<section class="panel"><div class="line"><h2>${tr('Visit journeys','Маршруты')}</h2><label>${tr('Event','Событие')}<select id="route-event"><option value="">${tr('Any event','Любое')}</option><option value="file">${tr('File request','Файл')}</option><option value="high_five">${tr('High five','Дали пять')}</option><option value="practice_pass">${tr('Task solved','Решили задание')}</option><option value="verified">${tr('Code checked','Проверили код')}</option><option value="bench_score">${tr('Benchmark scored','Получили баллы')}</option><option value="tool">${tr('WebMCP call','Вызвали WebMCP')}</option></select></label></div>
<p id="route-total"></p><div id="routes" class="visits-list"></div></section>
<section class="panel"><h2>WebMCP</h2><div class="metrics" id="web-metrics"></div><p>${tr('The first four counts show pages with browser signals. The last counts successful actions using the reported channel. These counts cover the selected visit category. Both signals can be simulated.','Первые четыре числа показывают страницы по сигналам браузера. Последнее показывает успешные действия через заявленный канал. Учтены визиты выбранной категории из списка выше. Оба сигнала можно имитировать.')}</p></section>
<section class="panel"><h2>${tr('Benchmark · 10 skills','Бенчмарк · 10 навыков')}</h2><p>${tr('All sources for the selected period, by start time. A blank answer or an unavailable WebMCP tool scores zero for that task.','Все источники за выбранный период по времени начала. Пустой ответ и недоступный WebMCP дают ноль за задание.')}</p>
<div class="metrics" id="bench-metrics"></div><details><summary>${tr('Results by skill','Результаты по навыкам')}</summary><div id="bench-skills" class="scroll"></div></details><details><summary>${tr('Starts by source','Источники запусков')}</summary><div id="bench-via" class="scroll"></div></details></section>
<section class="panel"><h2>${tr('Test funnel','Воронка тестов')}</h2><div class="metrics" id="funnel"></div></section>
<section class="panel"><h2>${tr('Invitations','Приглашения')}</h2><p>${tr('All sources, by the time the invitation was copied. Each invitation counts once per stage.','По времени копирования, для всех источников. Одно приглашение учитывается один раз на каждом этапе.')}</p><div class="metrics" id="invites"></div></section>
<section class="panel"><div class="line"><h2>${tr('Who gave a high five','Кто дал пять')}</h2>
<div class="tools"><select id="kind" aria-label="${tr('Action source','Происхождение действия')}"><option value="">${tr('All clients','Все клиенты')}</option><option value="agent_verified">${tr('Verified','Подтверждённые')}</option><option value="agent_hint">${tr('Possible agents','Возможные агенты')}</option><option value="unknown">${tr('Unknown','Неизвестные')}</option><option value="crawler">${tr('Crawlers','Роботы')}</option><option value="fetcher">${tr('Fetchers','Загрузчики')}</option></select>
<select id="channel" aria-label="${tr('Method','Способ')}"><option value="">${tr('Both methods','Оба способа')}</option><option value="ui">${tr('Button','Кнопка')}</option><option value="webmcp">WebMCP</option></select></div></div>
<p id="breakdown"></p><div class="scroll" id="feed"></div><details><summary>${tr('Action breakdown','Разбивка действий')}</summary><div class="scroll" id="split"></div></details></section>
<section class="panel"><h2>${tr('Page requests by client','Кто заходил')}</h2><p id="page-total"></p><div class="scroll" id="visits"></div><details><summary>${tr('Hourly HTML requests','Запросы HTML по часам')}</summary><div id="hours" class="scroll"></div></details></section>
<section class="panel"><h2>${tr('Guides and GitHub referrals','Статьи и переходы из GitHub')}</h2>
<p>${tr('We count requests for pages and files on our site separately. The table shows cat test starts by link tag. We cannot see views on GitHub itself. Anyone can change a tag.','Запросы к страницам и файлам на нашем сайте считаются отдельно. В таблице ниже видны запуски теста с котом по меткам ссылок. Сами просмотры на GitHub нам неизвестны. Метку можно изменить.')}</p>
<div class="scroll" id="guide-outcomes"></div>
<details><summary>${tr('Guide traffic on this site','Чтение материалов на сайте')}</summary><div class="scroll" id="guide-traffic"></div></details></section>
<section class="panel"><h2>${tr('Agent playground','Тренажёр агентов')}</h2><p>${tr('Tasks in the selected period. A task starts when a visitor enters or submits an answer. A tag alone cannot verify the source. The source filter applies to the main test.','Отдельные задания за выбранный период. Запуск учитывается при вводе или отправке ответа. Метка входа не доказывает источник. Фильтр «Вход» относится к основному тесту.')}</p>
<div id="lab-metrics" class="metrics"></div><div class="scroll" id="lab-groups"></div>
<details><summary>${tr('Page and data requests','Обращения к страницам и данным')}</summary><div class="scroll" id="lab-traffic"></div></details></section>
</div></main>`,'<link rel="stylesheet" href="/admin.css?v=8"><script defer src="/assets/admin.js?v=10"></script>',lang)
}
