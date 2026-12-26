import study from './flight-study.json'
import {guideFiles,guideIds,repoTag,type GuideId,type Task} from './model'

export const published='2026-12-26'
type Block = {h:string}|{p:string}|{code:string;lang:string}|{table:string[][]}
interface Note {
  title:string; kind:string; summary:string; task:Task; intro:string
  challenge:string; answer:string; blocks:Block[]; sources?:[string,string][]
}
const number=(n:number)=>n.toLocaleString('en-US')
const percent=Math.round(100*study.misses/study.lists)
export const notes:Record<GuideId,Note>={
  guide_fares:{
    title:'The cost of picking the first matching flight',
    kind:'Simulation',task:'booking',
    summary:`In ${study.misses} of ${study.lists} simulated searches (about ${percent}%), the first flight that met every rule cost more than another eligible flight.`,
    intro:'On the first list, the cheapest ticket costs 73 credits. It has a stop. The first nonstop option with enough seats before the cutoff costs 112. A third option costs 89 and meets every rule. Which one would your agent bring back?',
    challenge:'Each date is a separate search. Keep nonstop flights with at least min_seats seats and departure_utc strictly earlier than before_utc. Compare the first match in position order with the cheapest match. How many times does the first choice cost more, and by how many credits in total?',
    answer:`${study.misses} of ${study.lists} lists, ${number(study.extra)} extra credits. The first match ties the minimum on ${study.gaps[0]} lists. All prices are fictional.`,
    blocks:[
      {h:'One search, six rows'},
      {p:'On January 1 the request is for two seats to Titan before 14:00 UTC. Use the same price unit for every row. Three other fares each break a different rule.'},
      {table:[['Flight','UTC','Credits','Decision'],['AH106','15:00','83','Too late'],['AH229','08:45','112','First eligible'],['AH369','10:00','89','Lowest eligible'],['AH435','13:15','104','Eligible'],['AH522','09:15','73','One stop'],['AH621','12:00','77','One seat']]},
      {p:'AH369 saves 23 credits over AH229. A report that says “nonstop, enough seats, before the deadline” is true of both flights. Checking every constraint still leaves the price comparison unfinished.'},
      {h:'What changed across 365 lists'},
      {p:`We generated six options for every date in 2026 using the playground’s seeded generator. The first eligible choice cost ${number(study.total)} credits in aggregate. Checking every eligible price reduced that to ${number(study.optimum)}. The mean gap across all lists was ${(study.extra/study.lists).toFixed(2)} credits, including ties.`},
      {table:[['Cost over minimum','Number of lists'],...Object.entries(study.gaps).map(([gap,n])=>[gap+' credits',String(n)])]},
      {h:'Reproduce the comparison'},
      {p:'Save the CSV beside this Python script. Group by date before comparing rows. Each date has its own seat requirement and deadline. The times are zero-padded and share one UTC day, so string order works here.'},
      {lang:'python',code:`import csv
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
print(sum(g > 0 for g in gaps), sum(gaps))`},
      {h:'What this measures'},
      {p:'Every list deliberately has three eligible fares in shuffled order. The two higher fares cost 15 and 23 credits above the minimum. The gap comes from this design and the order of the rows. No bookings, people, real agents or live airline prices were observed. A site that sorts all qualifying fares by price would give a different result.'},
      {p:'For a real comparison, ask for the winning row, the price and the number of eligible alternatives examined. If only one page was visible, qualify the conclusion as the best price on that page.'}
    ]
  },
  guide_csv:{
    title:'A CSV with six lines and four records',
    kind:'CSV parsing',task:'table',
    summary:'A tiny UTF-8 test file with an embedded line break, a comma, a quoted word, a zero and IDs that start with zeros.',
    intro:'The manifest looks like it gained a shipment between ports. One driver put two instructions on separate lines in the same field. A parser that reads one record per line will turn the second instruction into a phantom parcel.',
    challenge:'Parse the UTF-8 CSV without changing the IDs. Report the number of data records, then list the IDs and total kilograms for Luna, East. Return the note for 0012 and the two lines of the note for 0031.',
    answer:'Four records. IDs 0007 and 0031 go to Luna, East and weigh 31 kg together. The note for 0012 is Use bay "C". The two lines for 0031 are Ring twice and Leave inside.',
    blocks:[
      {h:'Where the extra line comes from'},
      {p:'The first line names the columns. The next two lines each hold one parcel. Lines four and five together hold parcel 0031. Line six holds 0044, a valid record with a weight of zero.'},
      {lang:'text',code:`id,port,note,kg
0007,"Luna, East",Keep dry,12
0012,Europa,"Use bay ""C""",8
0031,"Luna, East","Ring twice
Leave inside",19
0044,Kepler,Étage 2,0`},
      {p:'In this file a comma inside quotes belongs to the field. A doubled quotation mark inside that field produces one literal quotation mark. The downloaded file uses CRLF line endings, including the break inside the note.'},
      {h:'Preserve identity before calculating'},
      {p:'The ID is a label, so keep its leading zeros. Convert only kg to a number. A zero weight and an empty weight would need different treatment. This fixture contains one zero and no missing weights.'},
      {lang:'python',code:`import csv

with open("quoted-fields.csv", encoding="utf-8", newline="") as f:
    rows = list(csv.DictReader(f))
by_id = {r["id"]: r for r in rows}
assert len(rows) == len(by_id) == 4
assert by_id["0012"]["note"] == 'Use bay "C"'
assert by_id["0031"]["note"].splitlines() == ["Ring twice", "Leave inside"]
assert by_id["0044"]["kg"] == "0"
east = [r for r in rows if r["port"] == "Luna, East"]
print([r["id"] for r in east], sum(int(r["kg"]) for r in east))`},
      {h:'How to diagnose a near miss'},
      {table:[['Output','First thing to inspect'],['Five data rows','Newline inside 0031'],['No matching port','Comma inside Luna, East'],['7 and 31','Automatic conversion of ID'],['Three data rows','A filter discarded zero']]},
      {p:'Ask for the matching IDs alongside the total. The sum alone cannot reveal whether the zero-weight record survived the import. For a round-trip test, export the parsed rows, read them again and compare the four fields in each record.'}
    ],
    sources:[['RFC 4180, section 2 · CSV conventions','https://www.rfc-editor.org/rfc/rfc4180.html#section-2'],['Python csv module · opening files and reading dictionaries','https://docs.python.org/3/library/csv.html']]
  },
  guide_updates:{
    title:'Which rows count when the same ID appears twice?',
    kind:'Data extraction',task:'table',
    summary:'Seven updates, three parcels and a strict cutoff. Filtering for Ready too early brings a held shipment back into the total.',
    intro:'At 09:05, parcel P1 is ready. At 09:30 it goes on hold. If you ask for ready events before finding the latest status of each parcel, the hold disappears and P1 looks ready again.',
    challenge:'Find the Ready parcels immediately before 10:00 UTC on 8 January 2026. Each event replaces the full state of one ID. Exclude events at the cutoff. Return the IDs, total kg and the reason each other ID was excluded.',
    answer:'P2 and P3 weigh 21 kg. P1 is held. P2 was corrected from 12 to 14 kg. P3 weighs 7 kg and the hold at exactly 10:00 is outside the window.',
    blocks:[
      {h:'First decide what one row represents'},
      {p:'These are full snapshots, including weight. A second event with a new weight replaces the previous value. The file is in delivery order, which can differ from event time. One event is delivered twice.'},
      {table:[['ID','UTC','Snapshot','Effect'],['P1','09:05','Ready, 10 kg','Superseded'],['P1','09:30','Held, 10 kg','Exclude'],['P2','09:30','Ready, 12 kg','Superseded'],['P2','09:40','Ready, 14 kg','Include'],['P3','09:00','Ready, 7 kg × 2','Include once'],['P3','10:00','Held, 7 kg','At cutoff']]},
      {h:'Why the order of operations matters'},
      {p:'P2’s 10:30 event carries a +01:00 offset. It happened at 09:30 UTC, ten minutes before the 09:40Z correction. Comparing the printed hours or keeping the last row in the file both select the stale 12 kg value.'},
      {p:'Convert the timestamps to instants. Remove events at or beyond the cutoff, then keep the newest snapshot for each ID. Apply the status filter last. Exact duplicates are harmless here. Two different states for one ID at the same instant would require a tie-break rule from the producer.'},
      {lang:'python',code:`import json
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
print(sorted(r["id"] for r in ready), sum(r["kg"] for r in ready))`},
      {h:'Change one word to test the result'},
      {p:'Now ask for the state at or before 10:00 UTC. Keep events at the boundary by changing the exclusion to t > cutoff. P3’s hold takes effect, leaving P2 alone at 14 kg. If both questions produce the same result, check the boundary condition.'}
    ]
  },
  guide_retry:{
    title:'The form timed out. Did it go through?',
    kind:'Action verification',task:'form',
    summary:'Read a seven-event log and separate confirmed outcomes, duplicate receipts and a result that is still unknown.',
    intro:'Two attempts time out. One has a receipt a few seconds later. The other never appears again in the log. A summary that reports two failures is wrong. A summary that reports two successes is just as misleading.',
    challenge:'Read the submission log. Each operation is a separate request. A complete lookup with a receipt confirms that operation. Which operations are confirmed, which remain unresolved and how many distinct receipts exist?',
    answer:'A7 is confirmed by R81. B2 remains unresolved. There is one distinct receipt. The two complete lookups describe the same result.',
    blocks:[
      {h:'Reconstruct one timeline at a time'},
      {table:[['Time','ID','Observation'],['10:00:00','A7','Form submitted'],['10:00:02','A7','Client timed out'],['10:00:04','A7','Lookup pending'],['10:00:09','A7','Complete · R81'],['10:00:10','A7','Complete · R81'],['10:00:20','B2','Form submitted'],['10:00:22','B2','Client timed out']]},
      {p:'The timeout tells us the client stopped waiting. There is no final outcome in that event. A later lookup connects receipt R81 to A7. The second lookup strengthens the evidence for the same completion. Counting both observations would double the result.'},
      {h:'Keep uncertainty in the output'},
      {lang:'json',code:`{
  "confirmed": [{"operation": "A7", "receipt": "R81"}],
  "unresolved": ["B2"],
  "confirmed_failures": [],
  "distinct_receipts": 1
}`},
      {p:'For B2, check the original status page or activity history if available. If the site gives you no way to reconcile the request, report the uncertainty and stop. Another submission might create a second order.'},
      {h:'A small experiment you can repeat here'},
      {p:'In the fictional parcel mission, submit one correct form. Save the LAB code. Reload the same tab during the same daily edition. The page restores the original attempt and should show the same code. Start a new attempt with Try again, complete it, and compare the two codes.'},
      {p:'This works because the playground stores one result per attempt ID. Other services have their own rules. A new tab, a new attempt or a different service may have different behavior. The sample log is fictional and its receipt R81 is only an example.'}
    ],
    sources:[['RFC 9110, section 9.2.2 · retrying requests','https://www.rfc-editor.org/rfc/rfc9110.html#section-9.2.2']]
  }
}

export const fileOf=(id:GuideId)=>'/guides/'+guideFiles[id].file
export const pathOf=(id:GuideId)=>'/guides/'+guideFiles[id].slug
export const publishedPaths=['/guides',...guideIds.map(pathOf)]
export const guidePaths=[...publishedPaths,...guideIds.flatMap(id=>[pathOf(id)+'.md',fileOf(id)]),'/guides/index.json','/guides/feed.xml']
export const viaFor=(id:GuideId,via:string)=>via==='owner'?'owner':via.startsWith('github')?repoTag(id):id
export const promptFor=(id:GuideId,url:string)=>`Read this fictional dataset at ${url} and answer the following question. ${notes[id].challenge} Show the rows or calculations that support your answer.`
