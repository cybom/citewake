import { clean, findQuote, tokenize } from "./text.js";
import { notebook } from "./notebook.js";
import { indexSources, suggestions } from "./search.js";

export const CATEGORIES = ["anchored", "review", "changed", "elsewhere", "multiple", "missing"];
const aliases = new Map([
  ["minutes", "min"],
  ["minute", "min"],
  ["mins", "min"],
  ["分钟", "min"],
  ["分", "min"],
  ["hours", "h"],
  ["hour", "h"],
  ["hrs", "h"],
  ["hr", "h"],
  ["小时", "h"],
  ["days", "day"],
  ["天", "day"],
  ["years", "year"],
  ["年", "year"],
  ["weeks", "week"],
  ["周", "week"],
  ["months", "month"],
  ["个月", "month"],
  ["seconds", "s"],
  ["second", "s"],
  ["sec", "s"],
  ["秒", "s"],
  ["percent", "%"],
  ["people", "passengers"],
  ["passenger", "passengers"],
  ["人", "passengers"],
]);
const quantity =
  /([$€£¥])?([+\-−]?(?:\d{1,3}(?:,\d{3})+|\d+)(?::\d{2}){1,2}|[+\-−]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)(?:\s*(%|分钟|小时|个月|公里|千米|千克|分|天|周|年|秒|人|元|(?:percent|minutes?|mins?|hours?|hrs?|days?|years?|weeks?|months?|seconds?|sec|kg|km|mb|gb|ms|ml|passengers?|people|h|s)\b))?/giu;
function quantities(raw) {
  return [...clean(raw).toLowerCase().matchAll(quantity)].map((m) => {
    const unit = m[3] || "";
    return {
      raw: m[0],
      prefix: m[1] || "",
      n: m[2].replaceAll(",", "").replace("−", "-"),
      unit: aliases.get(unit) ?? unit,
    };
  });
}
const negative = (text) =>
  /\b(no|not|never|except|cannot|without|prohibited|excluded|forbidden|unavailable|ineligible|denied)\b|n['’]t\b|不|没|无须|禁止|严禁|拒绝|不得|无法|未能|不可|取消|除外/iu.test(
    text,
  );
const overlap = (a, b) => {
  const left = new Set(tokenize(a)),
    right = new Set(tokenize(b));
  let matches = 0;
  for (const token of left) if (right.has(token)) matches++;
  return matches;
};

function evidenceFlags(item, doc, hit, question) {
  const flags = [];
  const asQuestion = (s) =>
    clean(s)
      .toLowerCase()
      .replace(/[?!.。！？]+$/u, "")
      .trim();
  if (/[?？]$/u.test(item.claim.trim()) || (question && asQuestion(item.claim) === asQuestion(question)))
    flags.push({ code: "question" });
  const compact = clean(hit.text).replace(/[^\p{L}\p{N}]/gu, "");
  if (Array.from(compact).length < (/\p{Script=Han}/u.test(compact) ? 4 : 8))
    flags.push({ code: "short" });
  const values = quantities(hit.text);
  const newNumbers = quantities(item.claim).filter(
    (v) =>
      !values.some(
        (x) => v.n === x.n && (!v.prefix || x.prefix === v.prefix) && (!v.unit || v.unit === x.unit),
      ),
  );
  if (newNumbers.length)
    flags.push({ code: "quantity", detail: [...new Set(newNumbers.map((n) => n.raw))].join(", ") });
  const containing = doc.spans.find(([start, end]) => start <= hit.start && end >= hit.end);
  const complete = containing ? doc.text.slice(...containing) : hit.text;
  if (negative(item.claim) !== negative(complete)) flags.push({ code: "polarity" });
  else if (negative(complete) !== negative(hit.text)) flags.push({ code: "clipped" });
  if (!overlap(item.claim, hit.text)) flags.push({ code: "overlap" });
  if (
    /(?:\b(?:may|might|approximately|planned|proposed|estimated|could|subject to)\b|可能|预计|计划|大约|拟于|有望)/iu.test(
      complete,
    ) &&
    !/(?:\b(?:may|might|approximately|planned|proposed|estimated|could|subject to)\b|可能|预计|计划|大约|拟于|有望)/iu.test(
      item.claim,
    )
  )
    flags.push({ code: "certainty" });
  return flags;
}

/** Exact occurrence, provenance and surface checks are intentionally independent. */
export function inspect(index, item, question = "") {
  const doc = index.docs.get(item.source);
  const needle = clean(item.quote);
  const matches = doc ? findQuote(doc, needle) : [];
  const old = index.prior.get(item.source);
  const previous = old ? findQuote(old, needle) : [];
  const base = { item, matches, previous, flags: [], alternatives: [], candidates: [] };
  if (!needle) {
    return {
      ...base,
      status: "missing",
      flags: [{ code: "noQuote" }],
      candidates: suggestions(index, item),
    };
  }
  if (matches.length > 1) {
    return { ...base, status: "multiple", flags: [{ code: "multiple" }] };
  }
  if (matches.length === 1) {
    const flags = evidenceFlags(item, doc, matches[0], question);
    const moved = previous.length === 1 && previous[0].line !== matches[0].line;
    return { ...base, status: flags.length ? "review" : "anchored", flags, moved };
  }
  const alternatives = [];
  for (const [id, other] of index.docs) {
    if (id === item.source) continue;
    alternatives.push(...findQuote(other, needle, 2));
    if (alternatives.length >= 6) break;
  }
  const candidates = suggestions(index, item);
  const status = previous.length ? "changed" : alternatives.length ? "elsewhere" : "missing";
  const flags = [{ code: status === "missing" ? "notFound" : status }];
  if (!doc) flags.unshift({ code: "sourceId", detail: item.source });
  return { ...base, status, flags, alternatives, candidates };
}

export function audit(raw, index = null) {
  const book = notebook(raw);
  const db = index ?? indexSources(book.sources);
  const results = book.claims.map((claim) => inspect(db, claim, book.question));
  const counts = Object.fromEntries(CATEGORIES.map((k) => [k, 0]));
  for (const result of results) counts[result.status]++;
  return {
    format: "citewake/report-v1",
    title: book.title,
    total: results.length,
    needsReview: results.length - counts.anchored,
    counts,
    results,
  };
}
