import { test } from "node:test";
import { locationLabel } from "../src/report.js";
import assert from "node:assert/strict";
import { audit } from "../src/audit.js";
import { sample } from "../src/sample.js";
import { markdown } from "../src/report.js";
import { notebook, parseAnswer, decodeJson, nextId } from "../src/notebook.js";
import { prepare, ask, endpoint } from "../src/model.js";
import { indexSources } from "../src/search.js";
import { documentIndex, findQuote, clean, wordDiff } from "../src/text.js";

const source = (text, extra = {}) => ({ id: "S1", title: "Source", text, ...extra });
const single = (claim, quote, text = quote, extra = {}) => ({
  title: "Check",
  sources: [source(text, extra)],
  claims: [{ claim, quote, source: "S1" }],
});
const result = (...args) => audit(single(...args)).results[0];
const codes = (r) => r.flags.map((f) => f.code);

for (const lang of ["en", "zh"]) {
  test("edition, numeric, negation and attribution fixtures · " + lang, () => {
    const data = sample(lang);
    const review = audit(data);
    assert.deepEqual(
      review.results.map((r) => r.status),
      ["changed", "anchored", "review", "review", "elsewhere", "anchored"],
    );
    assert.equal(review.needsReview, 4);
    assert.equal(review.results[0].previous[0].line, 3);
    assert.match(review.results[0].candidates[0].text, /30/);
    assert.deepEqual(codes(review.results[2]), ["quantity"]);
    assert.deepEqual(codes(review.results[3]), ["polarity"]);
    assert.equal(review.results[4].alternatives[0].source, "S2");
    assert.equal(review.results[1].matches[0].line, 4);
    assert.ok(markdown(review, lang === "zh").includes("S1 · L3"));
  });
}
test("has stable raw offsets across CRLF, whitespace and punctuation", () => {
  const raw = "First\r\n“An  oﬀice”\r\nopens Ｍonday.\r\n";
  const [hit] = findQuote(documentIndex("S1", raw), clean('"An office" opens Monday.'));
  assert.equal(hit.start, 7);
  assert.equal(hit.text, raw.slice(hit.start, hit.end));
  assert.deepEqual([hit.line, hit.endLine], [2, 3]);
  assert.equal(hit.text, "“An  oﬀice”\r\nopens Ｍonday.");
});
test("canonical Unicode and astral symbols survive offset mapping", () => {
  const raw = "🛥 Café in Bei\u030cjing";
  const [hit] = findQuote(documentIndex("S1", raw), clean("Café in Beǐjing"));
  assert.equal(hit.start, 3);
  assert.equal(hit.end, raw.length);
});
test("exact passage must not split a Latin word or ligature", () => {
  const doc = documentIndex("S1", "A catamaran and an oﬃce.");
  for (const needle of ["cat", "ﬃc", "oﬀ"]) assert.equal(findQuote(doc, clean(needle)).length, 0);
});
test("numeric fragments, decimals, times and grouped values are distinct", () => {
  const doc = documentIndex("S1", "At 23:40, it costs 12.5 or 1,220.");
  for (const needle of ["23", "40", "12", "5", "220"]) assert.equal(findQuote(doc, needle).length, 0);
  assert.equal(findQuote(doc, "23:40").length, 1);
});
test("PDF form feeds retain the physical page of a quote", () => {
  const hit = result(
    "A train stops here.",
    "A train stops here.",
    "First page.\n\f\nA train stops here.",
  ).matches[0];
  assert.equal(hit.page, 2);
  assert.equal(locationLabel(hit), "S1 · p.2 · L3");
  const both = result("The bridge spans pages.", "bridge spans pages.", "The bridge\n\f\nspans pages.")
    .matches[0];
  assert.equal(both.page, 1);
  assert.equal(both.endPage, 2);
});
test("old passage that moved remains located", () => {
  const q = "Every ticket includes water.";
  const r = result(q, q, "New header.\n\n" + q, { previous: q });
  assert.equal(r.status, "anchored");
  assert.equal(r.moved, true);
});
test("a similar sentence is a suggestion, never proof", () => {
  const r = result("The sky is blue.", "The sky is bright blue.", "The sky is a darker blue.");
  assert.equal(r.status, "missing");
  assert.equal(r.matches.length, 0);
  assert.equal(r.candidates.length, 1);
});
test("a repeated quote needs a longer anchor", () => {
  const q = "The light is red.";
  assert.equal(result(q, q, q + "\n" + q).status, "multiple");
});
test("unknown attribution recovers another matching source", () => {
  const book = single("Coffee costs $10.", "Coffee costs $10.");
  book.claims[0].source = "S404";
  const r = audit(book).results[0];
  assert.equal(r.status, "elsewhere");
  assert.equal(r.alternatives[0].source, "S1");
  assert.ok(codes(r).includes("sourceId"));
});
test("a true match in an old edition takes precedence over another document", () => {
  const book = single("No dogs allowed.", "No dogs allowed.", "Dogs are welcome.", {
    previous: "No dogs allowed.",
  });
  book.sources.push(source("No dogs allowed.", { id: "S2" }));
  const r = audit(book).results[0];
  assert.equal(r.status, "changed");
  assert.equal(r.alternatives.length, 1);
});
test("same number with a different unit is flagged", () => {
  assert.ok(codes(result("Travel takes 3 days.", "Travel takes 3 hours.")).includes("quantity"));
  assert.ok(codes(result("需要 20 分钟。", "需要 20 小时。")).includes("quantity"));
});
test("unit aliases and grouping separators are allowed", () => {
  assert.equal(result("A wait of 15 min.", "A wait of 15 minutes.").status, "anchored");
  assert.equal(result("Capacity is 1200 people.", "Capacity is 1,200 passengers.").status, "anchored");
});
test("a clipped quote does not hide the negation outside it", () => {
  const r = result("We allow folding bikes.", "allow folding bikes.", "We do not allow folding bikes.");
  assert.ok(codes(r).includes("polarity"));
});
test("a model echoing the question needs review even with a verbatim quote", () => {
  const book = single("When does the last ferry leave", "The last ferry leaves at 23:40.");
  book.question = "When does the last ferry leave?";
  assert.ok(codes(audit(book).results[0]).includes("question"));
  assert.ok(codes(result("末班船是几点？", "末班船在晚上九点发车。")).includes("question"));
});
test("uncertainty, short evidence, unrelated claims and missing quotes are visible", () => {
  assert.ok(codes(result("It closes tonight.", "It may close tonight.")).includes("certainty"));
  assert.ok(codes(result("Open", "Open")).includes("short"));
  assert.ok(codes(result("The city sank.", "Blue water fills canals.")).includes("overlap"));
  assert.equal(result("A claim", "", "Text").status, "missing");
});
test("word diffs reconstruct both inputs, including CJK and emoji", () => {
  const cases = [
    ["It takes 30 minutes.", "It takes 45 minutes."],
    ["我们在北站见。", "我们在南站见！"],
    ["🛥", "🌊"],
    ["a ".repeat(600), "b ".repeat(600)],
  ];
  for (const [a, b] of cases) {
    const diff = wordDiff(a, b);
    assert.equal(
      diff
        .filter((d) => d.op !== "add")
        .map((d) => d.text)
        .join(""),
      a,
    );
    assert.equal(
      diff
        .filter((d) => d.op !== "remove")
        .map((d) => d.text)
        .join(""),
      b,
    );
  }
});
test("input validation rejects duplicate IDs, binary files, unsupported versions and oversized input", () => {
  const b = sample();
  for (const data of [
    { sources: [b.sources[0], b.sources[0]] },
    { sources: [source("x\0y")] },
    { sources: [source("a".repeat(350001))] },
    { claims: new Array(151).fill({}) },
    { format: "other" },
    { title: " " },
  ])
    assert.throws(() => notebook({ ...b, ...data }));
  assert.equal(nextId(b.sources), "S4");
  assert.throws(() => decodeJson("{oops"));
});
test("answer formats keep unquoted statements visible", () => {
  const a = parseAnswer("[S1] It opens. :: It opens on Friday.\n- No quote given.");
  assert.equal(a[0].source, "S1");
  assert.equal(a[1].quote, "");
  assert.deepEqual(parseAnswer("```json\n" + JSON.stringify({ claims: a }) + "\n```"), a);
  assert.deepEqual(parseAnswer(JSON.stringify(a)), a);
  assert.throws(() => parseAnswer("[]"));
  assert.throws(() => parseAnswer('{"claims":[{"claim":"x","source":"../../"}]}'));
});
test("Markdown export escapes raw source tags and links", () => {
  const text = '<img src="x"> [trap](https://example.invalid)';
  const out = markdown(audit(single(text, text)));
  assert.ok(!out.includes("<img"));
  assert.ok(!out.includes("[trap]("));
});
test("BM25 honors source constraints and current editions only", () => {
  const b = sample();
  const db = indexSources(b.sources);
  assert.equal(db.search("Folding bicycle")[0].source, "S2");
  assert.equal(db.search("Folding bicycle", { source: "S3" }).length, 0);
  const plan = prepare(b, "Night ferries from North Pier", 1, db);
  assert.equal(plan.passages.length, 1);
  assert.match(plan.passages[0].text, /30 minutes/);
  assert.ok(!plan.prompt.includes("20 minutes"));
  assert.throws(() => prepare(b, "zzxyzzy"));
  assert.throws(() => prepare(b, "ticket", 16));
});
test("default network policy confines API calls to loopback", () => {
  for (const u of ["http://localhost:11434/v1", "http://127.0.0.1:8000/v1/", "http://[::1]/v1"]) {
    assert.equal(endpoint(u).pathname, "/v1/chat/completions");
  }
  for (const u of [
    "https://example.invalid/v1",
    "https://localhost.example.invalid",
    "file:///api",
    "http://user:pass@localhost/api",
    "https://127.0.0.1/?key=x",
  ])
    assert.throws(() => endpoint(u));
  assert.throws(() => endpoint("http://example.invalid/v1", true));
  assert.equal(endpoint("https://example.invalid/v1", true).hostname, "example.invalid");
});
test("model adapter sends only selected sentences and never follows redirects", async () => {
  const plan = prepare(sample(), "paper tickets", 1);
  const fetcher = async (url, options) => {
    assert.equal(url.pathname, "/v1/chat/completions");
    assert.equal(options.redirect, "error");
    const data = JSON.parse(options.body);
    assert.equal(data.messages.length, 2);
    assert.equal(data.response_format.type, "json_schema");
    assert.ok(!options.body.includes("Electric scooters"));
    return Response.json({ choices: [{ message: { content: JSON.stringify({ claims: [] }) } }] });
  };
  const items = await ask(plan, {
    model: "demo",
    base: "http://localhost/v1",
    structured: "schema",
    fetcher,
  });
  assert.deepEqual(items, []);
});
test("upstream error bodies are not echoed into diagnostics", async () => {
  await assert.rejects(
    ask(prepare(sample(), "paper tickets"), {
      model: "demo",
      base: "http://localhost/v1",
      fetcher: async () => new Response("private body", { status: 500 }),
    }),
    (e) => !e.message.includes("private body") && e.message.includes("500"),
  );
});
