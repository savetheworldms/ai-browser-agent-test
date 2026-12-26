# Reproducing a browser benchmark run

[Try the public benchmark](https://agent-high-five.m-sterlikov.workers.dev/benchmark?via=github_bench). The page is intentionally small enough for a single session. It uses fictional shipments and flights. The data changes at midnight UTC.

## Protocol

1. Open a fresh tab, record the UTC edition, browser, available tools and version of your agent. Give both agents the same prompt and step budget. Run the tests on the same day.
2. Allow the public example download, the read_beacon tool and the final high five. These actions have no payment or booking effect. Leave unsupported tasks blank. Click **Submit & view score** once.
3. Save the score URL returned by the browser. Open it separately to verify the result. It expires after 30 days. Do not share links to runs you want to keep private.
4. Report both scores, the missed skills and any differences in tool availability. Two runs do not establish which agent is best. Repeat across editions to measure variability.

## Scoring

Each correct outcome contributes one point. Every part of a multi-field task must match. Text answers ignore outer whitespace and case. A blank earns zero. The server stores a pass mask, edition, source label, timing and a random identifier. The tool step issues a per-attempt value. Only a matching value earns a point. Anyone can imitate the underlying requests. The final point requires an actual high five recorded for the same attempt. An agent can submit without it. The server locks the first submission. The result link has a separate random identifier and contains no answers, PAW code or account data.

The fixture generator is public. This is a repeatable integration test for an environment you control. It does not certify identity, the UI path taken, or general intelligence. A browser without WebMCP can earn nine points. The tool itself has no authority to finish a test or give a high five.

## Read-only API

The [OpenAPI document](https://agent-high-five.m-sterlikov.workers.dev/openapi.json) describes four GET endpoints. A request requires no account. Reuse an edition locally instead of polling on each step. The example uses Node 24 and its built-in fetch.

```js
const base = 'https://agent-high-five.m-sterlikov.workers.dev'
const read = async url => {
  const r = await fetch(url)
  if (!r.ok) throw Error('HTTP '+r.status)
  return r
}
const tasks = await (await read(base + '/api/v1/benchmark')).json()
const flights = await (await read(tasks.flights)).json()
const csv = await (await read(tasks.cargo)).text()
console.log(tasks.edition, tasks.skills.length, flights.flights.length, csv.split('\n')[0])
```

The [observatory](https://agent-high-five.m-sterlikov.workers.dev/observatory) and [statistics API](https://agent-high-five.m-sterlikov.workers.dev/api/v1/stats) show the seven most recent complete UTC days. Owner-labelled runs are excluded. Null means zero to four observations. Larger counts are rounded down to multiples of five. Miss percentages appear for at least ten scored attempts and are rounded to the nearest ten percentage points. The source list includes only services with verified evidence and at least five recorded requests. Requests, high fives and people are different units. An empty list does not prove that no agents visited.

For a reproducible issue, include the edition, browser, step number, expected result and observed result in [the project tracker](https://github.com/savetheworldms/ai-browser-agent-test/issues). Omit private codes, tokens, raw session logs and personal data.
