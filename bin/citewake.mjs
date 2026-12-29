#!/usr/bin/env node
import { parseArgs } from "node:util";
import { readFile, writeFile, stat, access } from "node:fs/promises";
import { basename } from "node:path";
import { audit } from "../src/audit.js";
import { notebook, decodeJson, parseAnswer, NotebookError } from "../src/notebook.js";
import { markdown } from "../src/report.js";
import { prepare, ask } from "../src/model.js";
import { sample } from "../src/sample.js";

const usage = `Citewake · verify quotations against their sources

  node bin/citewake.mjs demo [--zh] [-o notebook.json]
  node bin/citewake.mjs audit notebook.json [--strict] [--markdown] [--zh]
  node bin/citewake.mjs prepare source.md ... -q "Question" [--limit 6]
  node bin/citewake.mjs import source.md ... --answer answer.txt [-o notebook.json]
  node bin/citewake.mjs ask source.md ... -q "Question" --model NAME [-o notebook.json]

A single notebook.json can replace the source files. Only ask makes a model request.
Default API base is http://127.0.0.1:11434/v1. For remote use pass --base HTTPS_URL
and --allow-remote. Optional CITEWAKE_API_KEY is read only by ask.
Use --structured json (default), schema or off. --strict returns 1 for items needing
review or an empty audit. Data and usage errors return 2. Files are never overwritten.`;

const read = async (path) => {
  const info = await stat(path);
  if (!info.isFile() || info.size > 8000000)
    throw new NotebookError("Expected a regular file no larger than 8 MB.");
  return new TextDecoder("utf-8", { fatal: true }).decode(await readFile(path));
};
async function load(files, title) {
  if (!files.length) throw new NotebookError("Provide a notebook or at least one text file.");
  if (files.length === 1 && files[0].toLowerCase().endsWith(".json")) {
    return notebook(decodeJson(await read(files[0])));
  }
  if (files.length > 24) throw new NotebookError("Use up to 24 source files.");
  const sources = [];
  for (const file of files) {
    if (!/\.(?:txt|md|markdown)$/i.test(file))
      throw new NotebookError("Use .txt, .md, .markdown or one notebook.json.");
    sources.push({ id: "S" + (sources.length + 1), title: basename(file), text: await read(file) });
  }
  return notebook({ title: title || sources[0].title, sources, claims: [] });
}
async function run() {
  const {
    values: args,
    positionals: [command, ...paths],
  } = parseArgs({
    allowPositionals: true,
    options: {
      help: { type: "boolean", short: "h" },
      zh: { type: "boolean" },
      strict: { type: "boolean" },
      markdown: { type: "boolean" },
      question: { type: "string", short: "q" },
      out: { type: "string", short: "o" },
      title: { type: "string" },
      base: { type: "string" },
      model: { type: "string" },
      answer: { type: "string" },
      limit: { type: "string" },
      "allow-remote": { type: "boolean" },
      structured: { type: "string" },
    },
  });
  if (!command || args.help) {
    console.log(usage);
    return;
  }
  if (!["demo", "audit", "prepare", "import", "ask"].includes(command))
    throw new NotebookError("Unknown command. See --help.");
  if (args.out) {
    try {
      await access(args.out);
      throw new NotebookError("Output exists. Choose a new path.");
    } catch (e) {
      if (e.code !== "ENOENT") throw e;
    }
  }
  let book = command === "demo" ? sample(args.zh ? "zh" : "en") : await load(paths, args.title);
  let output;
  if (command === "demo") {
    output = book;
  } else if (command === "audit") {
    if (paths.length !== 1 || !/\.json$/i.test(paths[0]))
      throw new NotebookError("audit requires a notebook.json.");
    const review = audit(book);
    output = args.markdown ? markdown(review, args.zh) : review;
    if (args.strict && (review.needsReview > 0 || review.total === 0)) process.exitCode = 1;
  } else {
    const question = args.question || book.question || "";
    if (command === "import") {
      if (!args.answer) throw new NotebookError("Specify --answer path.");
      output = notebook({ ...book, question, claims: parseAnswer(await read(args.answer)) });
    } else {
      const plan = prepare(book, question, Number(args.limit || 6));
      if (command === "prepare") output = plan.prompt;
      else {
        const claims = await ask(plan, {
          model: args.model,
          base: args.base ?? "http://127.0.0.1:11434/v1",
          allowRemote: args["allow-remote"] ?? false,
          key: process.env.CITEWAKE_API_KEY || "",
          structured: args.structured ?? "json",
        });
        output = notebook({ ...book, question, claims });
        const checked = audit(output);
        console.error(
          `Claims: ${checked.total}. Review: ${checked.needsReview}. Check all meanings manually.`,
        );
        if (!checked.total) console.error("The model returned no evidence-backed statements.");
      }
    }
  }
  const text =
    typeof output === "string" ? output.trimEnd() + "\n" : JSON.stringify(output, null, 2) + "\n";
  if (args.out) await writeFile(args.out, text, { flag: "wx", mode: 0o600 });
  else process.stdout.write(text);
}
run().catch((error) => {
  console.error("citewake: " + error.message);
  process.exitCode = 2;
});
