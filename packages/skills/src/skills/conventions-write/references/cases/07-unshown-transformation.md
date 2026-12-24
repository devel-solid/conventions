# Unshown transformation

The survey exporter must preserve field contents. “Standard CSV escaping” leaves readers guessing about backslashes and embedded line feeds. Pairing whole input records with their output shows how quote doubling and delimiters interact and why one record can occupy two lines.

## Before `csv-field-encoding.md`

```markdown inadequate/csv-field-encoding.md
---
trigger:
  - Read when writing survey CSV records or changing their field order, headers, or record terminators.
  - Read when escaping commas, quotes, or embedded line feeds in survey labels and notes.
---

# CSV field encoding

Export each survey record as `label` followed by `note`, with no header row. Separate the fields with a comma and end each record with a line feed.

Apply standard CSV escaping to punctuation and control characters in either field. Retain the original field contents so exported text can be read back accurately. Do not build rows by joining unescaped values: labels and notes can contain CSV punctuation, and those values must remain valid fields.
```

## After `csv-field-encoding.md`

````markdown corrected/csv-field-encoding.md
---
trigger:
  - Read when writing survey CSV records or changing their field order, headers, or record terminators.
  - Read when escaping commas, quotes, or embedded line feeds in survey labels and notes.
---

# CSV field encoding

Export each survey record as `label` followed by `note`, without a header. Separate fields with a comma and end every record with a line feed.

Enclose a field in double quotes when it contains a comma, a double quote, or a line feed. Inside an enclosed field, double each double quote. Preserve the field contents, including embedded line feeds; do not replace them with spaces or backslash escapes.

For this record:

```json
{ "label": "West, gate", "note": "He said \"ready\"." }
```

Write this CSV record, followed by a line feed:

```csv
"West, gate","He said ""ready""."
```

The comma in `West, gate` stays inside the first field. The doubled quotes represent the literal quotes around `ready`; `\"ready\"` would introduce backslashes instead of the agreed encoding.

A note containing a line feed also remains one field. This input:

```json
{ "label": "Route", "note": "Level 1\nLevel 2" }
```

Produces one CSV record spanning two physical lines, again followed by a record-ending line feed:

```csv
Route,"Level 1
Level 2"
```

The line feed inside the quotes belongs to the note. The line feed after the closing quote ends the record.
````
