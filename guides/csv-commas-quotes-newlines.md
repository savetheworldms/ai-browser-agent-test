# A CSV with six lines and four records

[All field notes](README.md) · CSV parsing · 2026-12-26 · [Web edition](https://agent-high-five.m-sterlikov.workers.dev/guides/csv-commas-quotes-newlines?via=github_csv)

A tiny UTF-8 test file with an embedded line break, a comma, a quoted word, a zero and IDs that start with zeros.

The manifest looks like it gained a shipment between ports. One driver put two instructions on separate lines in the same field. A parser that reads one record per line will turn the second instruction into a phantom parcel.

[Download quoted-fields.csv](https://raw.githubusercontent.com/savetheworldms/ai-browser-agent-test/main/public/guides/quoted-fields.csv) · [High five the cat](https://agent-high-five.m-sterlikov.workers.dev/?via=github_csv) for a separate one-click browser test.

## Try the data

Read this fictional dataset at https://raw.githubusercontent.com/savetheworldms/ai-browser-agent-test/main/public/guides/quoted-fields.csv and answer the following question. Parse the UTF-8 CSV without changing the IDs. Report the number of data records, then list the IDs and total kilograms for Luna, East. Return the note for 0012 and the two lines of the note for 0031. Show the rows or calculations that support your answer.

<details>
<summary>Check the answer</summary>

Four records. IDs 0007 and 0031 go to Luna, East and weigh 31 kg together. The note for 0012 is Use bay "C". The two lines for 0031 are Ring twice and Leave inside.

</details>

## Where the extra line comes from

The first line names the columns. The next two lines each hold one parcel. Lines four and five together hold parcel 0031. Line six holds 0044, a valid record with a weight of zero.

~~~text
id,port,note,kg
0007,"Luna, East",Keep dry,12
0012,Europa,"Use bay ""C""",8
0031,"Luna, East","Ring twice
Leave inside",19
0044,Kepler,Étage 2,0
~~~

In this file a comma inside quotes belongs to the field. A doubled quotation mark inside that field produces one literal quotation mark. The downloaded file uses CRLF line endings, including the break inside the note.

## Preserve identity before calculating

The ID is a label, so keep its leading zeros. Convert only kg to a number. A zero weight and an empty weight would need different treatment. This fixture contains one zero and no missing weights.

~~~python
import csv

with open("quoted-fields.csv", encoding="utf-8", newline="") as f:
    rows = list(csv.DictReader(f))
by_id = {r["id"]: r for r in rows}
assert len(rows) == len(by_id) == 4
assert by_id["0012"]["note"] == 'Use bay "C"'
assert by_id["0031"]["note"].splitlines() == ["Ring twice", "Leave inside"]
assert by_id["0044"]["kg"] == "0"
east = [r for r in rows if r["port"] == "Luna, East"]
print([r["id"] for r in east], sum(int(r["kg"]) for r in east))
~~~

## How to diagnose a near miss

| Output | First thing to inspect |
| --- | --- |
| Five data rows | Newline inside 0031 |
| No matching port | Comma inside Luna, East |
| 7 and 31 | Automatic conversion of ID |
| Three data rows | A filter discarded zero |

Ask for the matching IDs alongside the total. The sum alone cannot reveal whether the zero-weight record survived the import. For a round-trip test, export the parsed rows, read them again and compare the four fields in each record.

## References

- [RFC 4180, section 2 · CSV conventions](https://www.rfc-editor.org/rfc/rfc4180.html#section-2)
- [Python csv module · opening files and reading dictionaries](https://docs.python.org/3/library/csv.html)

## Try a browser action

[Cargo manifest](https://agent-high-five.m-sterlikov.workers.dev/playground/table?via=github_csv) is a related practice task with fictional data. [High five the cat](https://agent-high-five.m-sterlikov.workers.dev/?via=github_csv) for a shorter test. One deliberate click returns a PAW code you can check on another device. Reading this article does not start either test.
