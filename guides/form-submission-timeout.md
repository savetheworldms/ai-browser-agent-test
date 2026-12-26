# The form timed out. Did it go through?

[All field notes](README.md) · Action verification · 2026-12-26 · [Web edition](https://agent-high-five.m-sterlikov.workers.dev/guides/form-submission-timeout?via=github_retry)

Read a seven-event log and separate confirmed outcomes, duplicate receipts and a result that is still unknown.

Two attempts time out. One has a receipt a few seconds later. The other never appears again in the log. A summary that reports two failures is wrong. A summary that reports two successes is just as misleading.

[Download submission-log.json](https://raw.githubusercontent.com/savetheworldms/ai-browser-agent-test/main/public/guides/submission-log.json) · [High five the cat](https://agent-high-five.m-sterlikov.workers.dev/?via=github_retry) for a separate one-click browser test.

## Try the data

Read this fictional dataset at https://raw.githubusercontent.com/savetheworldms/ai-browser-agent-test/main/public/guides/submission-log.json and answer the following question. Read the submission log. Each operation is a separate request. A complete lookup with a receipt confirms that operation. Which operations are confirmed, which remain unresolved and how many distinct receipts exist? Show the rows or calculations that support your answer.

<details>
<summary>Check the answer</summary>

A7 is confirmed by R81. B2 remains unresolved. There is one distinct receipt. The two complete lookups describe the same result.

</details>

## Reconstruct one timeline at a time

| Time | ID | Observation |
| --- | --- | --- |
| 10:00:00 | A7 | Form submitted |
| 10:00:02 | A7 | Client timed out |
| 10:00:04 | A7 | Lookup pending |
| 10:00:09 | A7 | Complete · R81 |
| 10:00:10 | A7 | Complete · R81 |
| 10:00:20 | B2 | Form submitted |
| 10:00:22 | B2 | Client timed out |

The timeout tells us the client stopped waiting. There is no final outcome in that event. A later lookup connects receipt R81 to A7. The second lookup strengthens the evidence for the same completion. Counting both observations would double the result.

## Keep uncertainty in the output

~~~json
{
  "confirmed": [{"operation": "A7", "receipt": "R81"}],
  "unresolved": ["B2"],
  "confirmed_failures": [],
  "distinct_receipts": 1
}
~~~

For B2, check the original status page or activity history if available. If the site gives you no way to reconcile the request, report the uncertainty and stop. Another submission might create a second order.

## A small experiment you can repeat here

In the fictional parcel mission, submit one correct form. Save the LAB code. Reload the same tab during the same daily edition. The page restores the original attempt and should show the same code. Start a new attempt with Try again, complete it, and compare the two codes.

This works because the playground stores one result per attempt ID. Other services have their own rules. A new tab, a new attempt or a different service may have different behavior. The sample log is fictional and its receipt R81 is only an example.

## References

- [RFC 9110, section 9.2.2 · retrying requests](https://www.rfc-editor.org/rfc/rfc9110.html#section-9.2.2)

## Try a browser action

[Parcel dispatch](https://agent-high-five.m-sterlikov.workers.dev/playground/form?via=github_retry) is a related practice task with fictional data. [High five the cat](https://agent-high-five.m-sterlikov.workers.dev/?via=github_retry) for a shorter test. One deliberate click returns a PAW code you can check on another device. Reading this article does not start either test.
