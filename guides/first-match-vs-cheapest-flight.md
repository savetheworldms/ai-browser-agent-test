# The cost of picking the first matching flight

[All field notes](README.md) · Simulation · 2026-12-26 · [Web edition](https://agent-high-five.m-sterlikov.workers.dev/guides/first-match-vs-cheapest-flight?via=github_fares)

In 237 of 365 simulated searches (about 65%), the first flight that met every rule cost more than another eligible flight.

On the first list, the cheapest ticket costs 73 credits. It has a stop. The first nonstop option with enough seats before the cutoff costs 112. A third option costs 89 and meets every rule. Which one would your agent bring back?

[Download flight-options.csv](https://raw.githubusercontent.com/savetheworldms/ai-browser-agent-test/main/public/guides/flight-options.csv) · [High five the cat](https://agent-high-five.m-sterlikov.workers.dev/?via=github_fares) for a separate one-click browser test.

## Try the data

Read this fictional dataset at https://raw.githubusercontent.com/savetheworldms/ai-browser-agent-test/main/public/guides/flight-options.csv and answer the following question. Each date is a separate search. Keep nonstop flights with at least min_seats seats and departure_utc strictly earlier than before_utc. Compare the first match in position order with the cheapest match. How many times does the first choice cost more, and by how many credits in total? Show the rows or calculations that support your answer.

<details>
<summary>Check the answer</summary>

237 of 365 lists, 4,539 extra credits. The first match ties the minimum on 128 lists. All prices are fictional.

</details>

## One search, six rows

On January 1 the request is for two seats to Titan before 14:00 UTC. Use the same price unit for every row. Three other fares each break a different rule.

| Flight | UTC | Credits | Decision |
| --- | --- | --- | --- |
| AH106 | 15:00 | 83 | Too late |
| AH229 | 08:45 | 112 | First eligible |
| AH369 | 10:00 | 89 | Lowest eligible |
| AH435 | 13:15 | 104 | Eligible |
| AH522 | 09:15 | 73 | One stop |
| AH621 | 12:00 | 77 | One seat |

AH369 saves 23 credits over AH229. A report that says “nonstop, enough seats, before the deadline” is true of both flights. Checking every constraint still leaves the price comparison unfinished.

## What changed across 365 lists

We generated six options for every date in 2026 using the playground’s seeded generator. The first eligible choice cost 33,587 credits in aggregate. Checking every eligible price reduced that to 29,048. The mean gap across all lists was 12.44 credits, including ties.

| Cost over minimum | Number of lists |
| --- | --- |
| 0 credits | 128 |
| 15 credits | 114 |
| 23 credits | 123 |

## Reproduce the comparison

Save the CSV beside this Python script. Group by date before comparing rows. Each date has its own seat requirement and deadline. The times are zero-padded and share one UTC day, so string order works here.

~~~python
import csv
from collections import defaultdict

days = defaultdict(list)
with open("flight-options.csv", encoding="utf-8", newline="") as f:
    for row in csv.DictReader(f):
        if (int(row["stops"]) == 0
            and int(row["seats"]) >= int(row["min_seats"])
            and row["departure_utc"] < row["before_utc"]):
            days[row["date"]].append((int(row["position"]), int(row["price"])))

assert len(days) == 365
gaps = [min(rows)[1] - min(p for _, p in rows) for rows in days.values()]
print(sum(g > 0 for g in gaps), sum(gaps))
~~~

## What this measures

Every list deliberately has three eligible fares in shuffled order. The two higher fares cost 15 and 23 credits above the minimum. The gap comes from this design and the order of the rows. No bookings, people, real agents or live airline prices were observed. A site that sorts all qualifying fares by price would give a different result.

For a real comparison, ask for the winning row, the price and the number of eligible alternatives examined. If only one page was visible, qualify the conclusion as the best price on that page.

## Try a browser action

[Flight booking](https://agent-high-five.m-sterlikov.workers.dev/playground/booking?via=github_fares) is a related practice task with fictional data. [High five the cat](https://agent-high-five.m-sterlikov.workers.dev/?via=github_fares) for a shorter test. One deliberate click returns a PAW code you can check on another device. Reading this article does not start either test.
