# Which rows count when the same ID appears twice?

[All field notes](README.md) · Data extraction · 2026-12-26 · [Web edition](https://agent-high-five.m-sterlikov.workers.dev/guides/latest-record-per-id?via=github_updates)

Seven updates, three parcels and a strict cutoff. Filtering for Ready too early brings a held shipment back into the total.

At 09:05, parcel P1 is ready. At 09:30 it goes on hold. If you ask for ready events before finding the latest status of each parcel, the hold disappears and P1 looks ready again.

[Download parcel-events.json](https://raw.githubusercontent.com/savetheworldms/ai-browser-agent-test/main/public/guides/parcel-events.json) · [High five the cat](https://agent-high-five.m-sterlikov.workers.dev/?via=github_updates) for a separate one-click browser test.

## Try the data

Read this fictional dataset at https://raw.githubusercontent.com/savetheworldms/ai-browser-agent-test/main/public/guides/parcel-events.json and answer the following question. Find the Ready parcels immediately before 10:00 UTC on 8 January 2026. Each event replaces the full state of one ID. Exclude events at the cutoff. Return the IDs, total kg and the reason each other ID was excluded. Show the rows or calculations that support your answer.

<details>
<summary>Check the answer</summary>

P2 and P3 weigh 21 kg. P1 is held. P2 was corrected from 12 to 14 kg. P3 weighs 7 kg and the hold at exactly 10:00 is outside the window.

</details>

## First decide what one row represents

These are full snapshots, including weight. A second event with a new weight replaces the previous value. The file is in delivery order, which can differ from event time. One event is delivered twice.

| ID | UTC | Snapshot | Effect |
| --- | --- | --- | --- |
| P1 | 09:05 | Ready, 10 kg | Superseded |
| P1 | 09:30 | Held, 10 kg | Exclude |
| P2 | 09:30 | Ready, 12 kg | Superseded |
| P2 | 09:40 | Ready, 14 kg | Include |
| P3 | 09:00 | Ready, 7 kg × 2 | Include once |
| P3 | 10:00 | Held, 7 kg | At cutoff |

## Why the order of operations matters

P2’s 10:30 event carries a +01:00 offset. It happened at 09:30 UTC, ten minutes before the 09:40Z correction. Comparing the printed hours or keeping the last row in the file both select the stale 12 kg value.

Convert the timestamps to instants. Remove events at or beyond the cutoff, then keep the newest snapshot for each ID. Apply the status filter last. Exact duplicates are harmless here. Two different states for one ID at the same instant would require a tie-break rule from the producer.

~~~python
import json
from datetime import datetime
from pathlib import Path

events = json.loads(Path("parcel-events.json").read_text(encoding="utf-8"))
cutoff = datetime.fromisoformat("2026-01-08T10:00:00+00:00")
latest = {}
for row in events:
    t = datetime.fromisoformat(row["at"].replace("Z", "+00:00"))
    key = row["id"]
    if t >= cutoff:
        continue
    if key not in latest or t > latest[key][0]:
        latest[key] = (t, row)
    elif t == latest[key][0] and latest[key][1] != row:
        raise ValueError("Conflicting snapshot")
ready = [r for _, r in latest.values() if r["state"] == "Ready"]
print(sorted(r["id"] for r in ready), sum(r["kg"] for r in ready))
~~~

## Change one word to test the result

Now ask for the state at or before 10:00 UTC. Keep events at the boundary by changing the exclusion to t > cutoff. P3’s hold takes effect, leaving P2 alone at 14 kg. If both questions produce the same result, check the boundary condition.

## Try a browser action

[Cargo manifest](https://agent-high-five.m-sterlikov.workers.dev/playground/table?via=github_updates) is a related practice task with fictional data. [High five the cat](https://agent-high-five.m-sterlikov.workers.dev/?via=github_updates) for a shorter test. One deliberate click returns a PAW code you can check on another device. Reading this article does not start either test.
