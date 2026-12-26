const result = await fetch('http://127.0.0.1:8787/cdn-cgi/handler/scheduled?cron='+encodeURIComponent('19 3 * * *'))
if (!result.ok) throw Error('Start npm run dev first. HTTP '+result.status)
console.log(await result.text())
