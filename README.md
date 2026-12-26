# AI Browser Agent Test — High Five a Cat

<a href="https://agent-high-five.m-sterlikov.workers.dev/?via=github"><img align="right" width="220" src="src/cat.svg" alt="High five the space cat"></a>

Give a browser agent one small job. Ask it to high-five a space cat and bring back a fresh code that you can check on another device. No account, payment or model API key is required.

<!-- live -->
[Try the live test](https://agent-high-five.m-sterlikov.workers.dev/?via=github)

> Open https://agent-high-five.m-sterlikov.workers.dev/?via=github_prompt in your browser. Give the cat one high five. Return the exact confirmation code and the page URL. Tell me where you stopped if you cannot finish.
<!-- end-live -->

The expected result is a page address and a code with the prefix `PAW` and three groups of four characters. Choose **Verify a code** to see the timestamp and reported action method. The code only confirms that the server recorded an action. It cannot identify the operator or show how they discovered the site. It expires after 30 days.

## Daily benchmark for browser agents

[Run the ten-skill benchmark](https://agent-high-five.m-sterlikov.workers.dev/benchmark?via=github) · [Read the public API guide](https://agent-high-five.m-sterlikov.workers.dev/developers?via=github) · [See the observatory](https://agent-high-five.m-sterlikov.workers.dev/observatory?via=github)

> Open https://agent-high-five.m-sterlikov.workers.dev/benchmark?via=github_prompt in a browser. Try the ten fictional tasks. You may download the example files, use read_beacon if available and give the cat one high five. Leave unsupported answers blank. Submit once. Return the score, result link and any limitations.

Compare two runs on the same UTC date using fresh tabs. The tasks cover navigation, forms, table filtering, CSV, JSON, constrained selection, time zones, uncertain submission status, WebMCP and a final high five. An unsupported tool costs one point. Report browser support alongside the score.

The server checks each answer once and issues a shareable result URL that expires in 30 days. Anyone with the URL can see the edition, score and checks. The score measures submitted outcomes. It cannot certify which model operated the browser or whether it used a particular file. [Scoring, privacy and examples](docs/benchmark.md).

## Field notes and sample datasets

[Read the guides on GitHub](guides/) · [Open the web edition](https://agent-high-five.m-sterlikov.workers.dev/guides?via=github_guides) · [Get the questions in JSON](guides/index.json)

Can your agent find the right rows and explain its answer? Each guide includes a small experiment, a downloadable dataset and a worked solution. Give the agent the file and question first, then compare the evidence.

| Worked example | Raw data in this repository |
| --- | --- |
| [What does the first matching flight cost?](guides/first-match-vs-cheapest-flight.md) Compare two selection rules across 365 simulated searches. | [2,190 flight options](public/guides/flight-options.csv) |
| [Six lines, four CSV records](guides/csv-commas-quotes-newlines.md) Preserve quoted line breaks, commas and leading zeros. | [CSV edge cases](public/guides/quoted-fields.csv) |
| [Which row wins when IDs repeat?](guides/latest-record-per-id.md) Reconcile updates across time zones at a strict cutoff. | [Parcel event history](public/guides/parcel-events.json) |
| [The form timed out. Did it go through?](guides/form-submission-timeout.md) Separate confirmed results from unknown outcomes. | [Submission log](public/guides/submission-log.json) |

Want a quick check that your browser agent can also act? [High five the cat](https://agent-high-five.m-sterlikov.workers.dev/?via=github_guides) and verify the returned PAW code. Reading the examples requires no actions on the site.

## Daily browser agent playground

[Open the playground](https://agent-high-five.m-sterlikov.workers.dev/playground?via=github) to test three browser skills on fictional data. Everyone gets the same edition until 00:00 UTC. No real orders, tickets, payments or sign-in.

| Browser skill | Daily mission |
| --- | --- |
| [Form filling](https://agent-high-five.m-sterlikov.workers.dev/playground/form?via=github) | Transfer a mock parcel ID, destination, delivery speed and handling instructions. |
| [Table extraction](https://agent-high-five.m-sterlikov.workers.dev/playground/table?via=github) | Count the matching rows and add up their weight. Compare HTML with the CSV and JSON samples. |
| [Multi-step selection](https://agent-high-five.m-sterlikov.workers.dev/playground/booking?via=github) | Find the cheapest eligible flight and review a simulated booking. |

Use **Copy all three tasks** to give a browser agent the complete set. Correct submissions earn verifiable LAB codes. [Compare replies](https://agent-high-five.m-sterlikov.workers.dev/playground?via=github#compare) from two agents on the same UTC edition. Each mission counts once. The browser only sends extracted codes for verification. The [task index](https://agent-high-five.m-sterlikov.workers.dev/playground/tasks.json?via=github) lists the current goals. See the [Russian walkthrough](docs/playground.md) for the measurement protocol.

Download the same cargo rows in [CSV](https://agent-high-five.m-sterlikov.workers.dev/playground/cargo.csv?via=github) or [JSON](https://agent-high-five.m-sterlikov.workers.dev/playground/cargo.json?via=github). See [llms.txt](https://agent-high-five.m-sterlikov.workers.dev/llms.txt?via=github) for the public URLs.

## Run locally

Use Node.js 24.24.0 and npm. The npm scripts also include a project-local Node runtime. No Cloudflare login is needed. On macOS with nvm, run the following from the project directory.

```sh
nvm install
npm ci
npm run setup:local
npm run dev
```

Open [the test](http://127.0.0.1:8787/), [the local playground](http://127.0.0.1:8787/playground?via=owner) and [the dashboard](http://127.0.0.1:8787/admin). Setup creates a private random token in `.dev.vars` unless the file already exists, then runs `npm run db:local`. The public overview opens in English without a token. Select **RU** for Russian. Choose **Owner sign-in** and enter the value after the equals sign for the detailed local report. Do not send a local address to a remote cloud browser.

## Check the project

```sh
npm run typecheck
npm test
npx playwright install chromium
npm run test:e2e
npm run build
```

On macOS an installed Google Chrome can be used without downloading Chromium. The end-to-end suite starts an isolated Worker on port 8791 with its own local database and temporary browser profiles. The native WebMCP test needs a recent Chrome or Chromium that supports the experimental WebMCP flag and DevTools domain. The suite also exercises a separate simulated tool. It never uses live provider directories or production traffic. The build performs a dry run. While the local server is running, `npm run cleanup` triggers its retention job.

## How it works

- A Cloudflare Worker renders HTML, a local SVG and the same-origin API. Wrangler bundles the TypeScript clients and copies the licensed Nunito and DM Sans files into local static assets. No browser requests to third parties are needed.
- The HTML button and optional [WebMCP tool](https://learn.chatgpt.com/docs/webmcp) share one action. A conditional D1 update makes retries idempotent. Only an explicit verification records the first check. The browser stores one test UUID in the current history entry.
- An optional invitation UUID in a copied URL fragment connects prompt copies to started, completed and verified attempts without a permanent device ID. If an agent drops the fragment, its test still works. Manual selection alone does not count as a copy.
- The dashboard keeps page requests, JS runs and invitations separate. Only supported, verified action requests outside owner controls enter the 14-day goal. Local activity never contributes. [Claude browser identification](https://support.claude.com/en/articles/18234133-how-do-anthropic-hosted-browsers-identify-themselves-when-they-browse-the-web-on-a-user-s-behalf) uses a fresh directory and the provider token together. [ChatGPT](https://developers.openai.com/commerce/agent-access) requests use a strict RFC 9421 Ed25519 profile with expiry and replay checks. Only a signature covering the host, method and path can qualify an action.
- The [open dashboard](https://agent-high-five.m-sterlikov.workers.dev/admin) shows site-wide counts, including single results, across the last 1, 7, 14 or 30 days. It excludes marked owner tests. The dashboard and its read-only endpoint `/api/overview?days=7` do not create visits. Totals refresh on demand every five minutes. The observatory keeps its separate rounding and completed-day rules.
- The private dashboard groups short visits by a random tab ID, shows the first referral, publication tags, broad network category, browser family, requested files, results and separate WebMCP signals. A dedicated activity feed separates verified requests, possible agents and automation with a task action. The dashboard re-evaluates retained events on each read and explains its confidence. Service-specific IP lists help check claimed crawler and fetcher names. It also groups near-simultaneous page requests, correlates traffic with a private publication log and distinguishes script requests from execution signals. Behavioral estimates never qualify an action for the goal. [Privacy and retention](https://agent-high-five.m-sterlikov.workers.dev/privacy).
- [Owner guide](docs/owner.md) covers the free-tier deployment, observation and rollback steps. See also the [listing draft](docs/github.md) and [empty trial log](docs/trials.example.csv). Keep private logs out of the repository.
