# Citewake file format and decision rules

A UTF-8 notebook is the durable input. Reports contain derived evidence and cannot replace the notebook.

```json
{
  "format": "citewake/v1",
  "title": "Reading room",
  "question": "When does it close on Friday?",
  "sources": [{
    "id": "S1",
    "title": "Opening hours",
    "text": "On Fridays the room closes at 19:00.",
    "previous": "On Fridays the room closes at 18:00."
  }],
  "claims": [{
    "claim": "On Fridays the room closes at 18:00.",
    "source": "S1",
    "quote": "On Fridays the room closes at 18:00."
  }]
}
```

The preceding example yields `changed`. Change the quote alone to 19:00 and the status becomes `review`. Update the claim too and the status becomes `anchored`.

- IDs are unique, case sensitive and match `[a-zA-Z][a-zA-Z0-9_.-]{0,35}`. `previous` and `question` are optional. A missing or unknown citation remains visible for review.
- A model answer can contain just `{"claims":[...]}` or an array. The line format `[ID] Claim :: Exact quote` splits at the first space-delimited `::`. Use JSON for multiline text. A model may abstain with an empty array.
- Limits are measured in UTF-16 units. Each source edition holds up to 350,000 units. The total across all editions is 1.2 million. Each claim and each quotation can use 1,800 units. The caps are 24 sources, 150 claims and 30,000 current sentence windows.
- `citewake/report-v1` results preserve the claim, status, flags, current and previous matches, alternatives in other documents and ranked suggestions. For each passage, `start` is inclusive and `end` exclusive in the original JS string. Lines and physical pages start at one. A form feed separates pages. Multi-page PDFs include page ranges in the evidence. Matches are capped for display, so do not use the array lengths as corpus frequencies.

## How the status is chosen

| Condition in evaluation order | Status | Next action |
| --- | --- | --- |
| Empty quotation | `missing` | Supply a continuous passage |
| Multiple hits in the cited edition | `multiple` | Quote a longer, distinctive span |
| One hit with a surface warning | `review` | Inspect the claim in context |
| One hit without a warning | `anchored` | Review meaning and applicability |
| No current hit, but one in the prior edition | `changed` | Compare the old text to the suggested replacement |
| No match there, but found in another current source | `elsewhere` | Check the ID and authorship |
| No match anywhere | `missing` | Read suggested passages or withdraw the claim |

Matching is case sensitive after compatibility normalization, whitespace folding and limited punctuation substitutions. The index retains the original boundaries through ligature expansion and skips partial Latin words and partial numbers. Text may still move to another line without changing its status.

Numbers, selected units, negation, hedges, very short quotes, missing lexical overlap and questions can trigger a warning. These heuristics do not perform arithmetic, resolve pronouns, test logical entailment or detect all contradictions. Equivalent unit conversions or cross-language paraphrases may need manual review. An unsupported conclusion can still pass.

## Retrieval and revision review

For suggestions, Citewake indexes only the current edition. A BM25-style scorer uses word tokens and Han character sequences, prioritizing rare query terms. The prompt builder takes six passages by default. Use `--limit` with an integer from 1 to 15. Local retrieval can miss a paraphrase. Inspect the prepared prompt before relying on it.

A suggested passage never promotes a claim to `anchored`. The editor shows a token diff and lets the reviewer choose both the passage and the revised statement. The next audit starts from the saved text. Keep separate notebooks for long revision histories.

## Small integration

```js
import { readFile } from "node:fs/promises";
import { audit } from "./src/audit.js";

const book = JSON.parse(await readFile("examples/ferry.json", "utf8"));
const { results } = audit(book);
console.table(results.map(({ item, status, flags }) => ({
  source: item.source, status, issues: flags.map(x => x.code).join(", ")
})));
```

See the [English](../examples/ferry.json) and [Chinese](../examples/ferry.zh-CN.json) fixtures and [regression tests](../tests/audit.test.js).
