# Browser agent field notes

Four worked examples for testing data extraction, comparison and action verification. Each one comes with a file you can give to an agent, an answer to check and a breakdown of the reasoning. All the data is fictional.

[High five the cat](https://agent-high-five.m-sterlikov.workers.dev/?via=github_guides) to test a single browser action. The button issues a fresh code that another browser can verify. No account or payment is required.

## Pick a question

- [The cost of picking the first matching flight](first-match-vs-cheapest-flight.md) · [flight-options.csv](https://raw.githubusercontent.com/savetheworldms/ai-browser-agent-test/main/public/guides/flight-options.csv)

  In 237 of 365 simulated searches (about 65%), the first flight that met every rule cost more than another eligible flight.

- [A CSV with six lines and four records](csv-commas-quotes-newlines.md) · [quoted-fields.csv](https://raw.githubusercontent.com/savetheworldms/ai-browser-agent-test/main/public/guides/quoted-fields.csv)

  A tiny UTF-8 test file with an embedded line break, a comma, a quoted word, a zero and IDs that start with zeros.

- [Which rows count when the same ID appears twice?](latest-record-per-id.md) · [parcel-events.json](https://raw.githubusercontent.com/savetheworldms/ai-browser-agent-test/main/public/guides/parcel-events.json)

  Seven updates, three parcels and a strict cutoff. Filtering for Ready too early brings a held shipment back into the total.

- [The form timed out. Did it go through?](form-submission-timeout.md) · [submission-log.json](https://raw.githubusercontent.com/savetheworldms/ai-browser-agent-test/main/public/guides/submission-log.json)

  Read a seven-event log and separate confirmed outcomes, duplicate receipts and a result that is still unknown.

## How to use the examples

Give the agent just the file and question from “Try the data”. Keep the worked solution for your own check. Ask for the selected IDs and intermediate totals so you can see exactly where a mismatch occurred.

For hands-on browser tasks, open the [daily playground](https://agent-high-five.m-sterlikov.workers.dev/playground?via=github_guides). For a machine-readable list of the questions and files, see the [JSON index](index.json).

## Reproduce the flight experiment

From the repository root, run the following commands with Node.js 24 and Python 3 available.

~~~sh
npm ci
npm run study
npm run guides
npm test
~~~

The simulation reuses the flight generator in [missions.ts](../src/missions.ts). The [comparison script](../src/study.ts) writes no visitor data. The walkthroughs are generated from [one set of articles](../src/guide-content.ts).
