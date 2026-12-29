# Citewake

**An LLM quotes the timetable perfectly. The timetable changed yesterday.**

[**Review the live example →**](https://cybom.github.io/citewake/) · [简体中文](README.zh-CN.md) · [Download the offline app](https://github.com/cybom/citewake/raw/refs/heads/main/docs/index.html) · [File format and checks](docs/protocol.md) · [MIT](LICENSE)

Citewake connects each statement to a passage in a particular edition of a document. Check an answer, replace a source and see which quotes went stale. The browser workspace runs in a single HTML file. The CLI can also retrieve passages, ask a local model and check the result.

[![Citewake highlights a ferry schedule change from 20 to 30 minutes and offers a replacement for human review.](docs/workspace.png)](https://cybom.github.io/citewake/)

## Find four mistakes in a minute

Open [The last ferry home](https://cybom.github.io/citewake/). The timetable, tickets and boarding rules are fictional.

1. Select **Review replacement**. The new schedule says **30 minutes**. Update the claim before you save. Replacing the quote alone leaves a warning.
2. Under **Needs review**, inspect a fare of **$18** next to a real **$12** quote, then a scooter rule whose meaning flipped.
3. The bicycle quote is real but filed under the wrong source. Check the passage in **S2**, adopt it and inspect the result.
4. Choose **Export** to keep an editable notebook or a report. Edits live in this tab until you save them.

A **Located** result means a unique textual match passed a small set of surface checks. A true quotation can still support a misleading claim. Always check the context, source quality and interpretation yourself.

## Use your own sources

Choose **New audit**, paste text or open UTF-8 Markdown or text files. Give each claim a source ID and a continuous quotation. One line works as an answer.

```text
[S1] The reading room closes at 19:00. :: The reading room closes at 19:00 on Fridays.
```

That example illustrates a limitation. The text and time match, but the claim drops *on Fridays*. Read the full passage. Use **Sources → New edition** to keep one earlier version and rerun the audit.

**Build prompt** retrieves candidate passages. You decide whether to send that prompt to a model. **Paste answer** accepts lines like the one above or JSON from the [response schema](src/model.js).

## Run a check in CI

Node.js 20+ runs the CLI without installing packages.

```sh
git clone https://github.com/cybom/citewake.git
cd citewake
node bin/citewake.mjs audit examples/ferry.json --markdown
node bin/citewake.mjs audit examples/ferry.json --strict
```

The sample deliberately returns **1** in strict mode. Six claims produce two located passages, two warnings, one outdated quote and one incorrect attribution. Invalid input or a command error returns **2**. An empty set also fails strict mode.

```sh
node bin/citewake.mjs prepare guide.md fares.txt -q "What is the adult fare?" -o prompt.txt
node bin/citewake.mjs import guide.md fares.txt --answer answer.txt -o check.json
node bin/citewake.mjs audit check.json --markdown -o review.md
```

Keep file order stable. IDs are assigned as `S1`, `S2` and so on. A single notebook JSON preserves explicit IDs. Output paths must be new.

### Optional local generation

With a running OpenAI-compatible Chat Completions server, substitute the served model name. This example uses the [Ollama compatibility endpoint](https://docs.ollama.com/api/openai-compatibility).

```sh
node bin/citewake.mjs ask examples/ferry.json --model qwen2.5:0.5b -q "When does the last ferry leave North Pier?" -o reply.json
node bin/citewake.mjs audit reply.json --markdown
```

The default base is `http://127.0.0.1:11434/v1`. Change it with `--base`. Use `--structured schema` for a server that supports strict JSON Schema, `json` for JSON mode (default) or `off` for prompt-only formatting. The model must still return structured text. A small local Qwen2.5-0.5B-Instruct model served by llama.cpp was used for an English and Chinese smoke test. Repeating the question instead of answering it is one of the failure modes covered by the checks.

### Optional PDFs

For trusted PDFs with a text layer, use Python 3.10+ with `pypdf` in a virtual environment. Omit `--previous` for a single edition. Open the resulting file in the app or pass it to `prepare` or `ask`.

```sh
python -m pip install "pypdf>=6,<7"
python tools/pdf_sources.py schedule.pdf --previous older.pdf -o schedule.json
```

Page numbers follow physical PDF order. Columns, formulas and tables may extract incorrectly. Scans require separate OCR and verification.

## Privacy and development

- The browser uses in-memory data, embedded assets and `connect-src 'none'`. Use a downloaded copy for sensitive work. Review all exports, since notebooks contain full documents and reports include excerpts.
- Only `ask` contacts a model. It sends the question, selected current passages, their locations and instructions to the chosen server. Remote requests require HTTPS and `--allow-remote`. Set `CITEWAKE_API_KEY` only for a server you trust. Retrieved text may contain hostile instructions.
- `npm ci --ignore-scripts` installs development tools. Run `npm test`, `npm run build` and `npm run test:browser`. Set `BROWSER_PATH` to Chrome or Edge if needed. Commit the rebuilt `docs/index.html` alongside UI changes.

This project explores the citation problems that arise in retrieval pipelines like [RAGFlow](https://github.com/infiniflow/ragflow) and workflow tools like [Dify](https://github.com/langgenius/dify). All demo documents are invented. [MIT](LICENSE).
