import { documentIndex, passage, tokenize } from "./text.js";
import { NotebookError } from "./notebook.js";

function buildRows(docs) {
  const rows = [],
    frequencies = new Map();
  let length = 0;
  let spanCount = 0;
  for (const doc of docs) {
    spanCount += doc.spans.length;
    if (spanCount > 30000)
      throw new NotebookError("Too many sentences. Split the notebook into smaller sources.");
    for (const [start, end] of doc.spans) {
      const words = tokenize(doc.text.slice(start, end));
      const counts = new Map();
      for (const w of words) counts.set(w, (counts.get(w) ?? 0) + 1);
      if (!counts.size) continue;
      for (const term of counts.keys()) frequencies.set(term, (frequencies.get(term) ?? 0) + 1);
      rows.push({ doc, start, end, size: words.length, counts });
      length += words.length;
    }
  }
  return { rows, frequencies, average: length / rows.length || 1 };
}

/** Sparse BM25 retrieval. The ranking score is only meaningful within a query. */
export function indexSources(sources) {
  const docs = new Map(sources.map((s) => [s.id, documentIndex(s.id, s.text)]));
  const prior = new Map(
    sources.filter((s) => s.previous).map((s) => [s.id, documentIndex(s.id, s.previous)]),
  );
  const { rows, frequencies, average } = buildRows(docs.values());
  const postings = new Map();
  rows.forEach((r, i) => {
    for (const [term, n] of r.counts) {
      const list = postings.get(term) ?? [];
      list.push([i, n]);
      postings.set(term, list);
    }
  });
  function search(query, { limit = 5, source = null } = {}) {
    const words = [...new Set(tokenize(query))].filter((w) => frequencies.has(w));
    if (!words.length) return [];
    const scores = new Map();
    const terms = words.sort((a, b) => frequencies.get(a) - frequencies.get(b)).slice(0, 64);
    for (const w of terms) {
      const df = frequencies.get(w);
      const idf = Math.log(1 + (rows.length - df + 0.5) / (df + 0.5));
      for (const [ix, tf] of postings.get(w)) {
        const row = rows[ix];
        if (source && row.doc.id !== source) continue;
        const normalization = 1.2 * (0.25 + (0.75 * row.size) / average);
        scores.set(ix, (scores.get(ix) ?? 0) + (idf * tf * 2.2) / (tf + normalization));
      }
    }
    return [...scores.entries()]
      .sort((a, b) => b[1] - a[1] || a[0] - b[0])
      .slice(0, limit)
      .map(([ix, score]) => {
        const row = rows[ix];
        const matches = terms.filter((w) => row.counts.has(w));
        return {
          ...passage(row.doc, row.start, row.end),
          score: Math.round(score * 1000) / 1000,
          matches,
        };
      });
  }
  return { docs, prior, search };
}

export function suggestions(index, claim) {
  const query = claim.quote || claim.claim;
  const own = claim.source ? index.search(query, { source: claim.source, limit: 2 }) : [];
  const all = index.search(query, { limit: 5 });
  const combined = [];
  for (const item of [...own, ...all]) {
    if (!combined.some((x) => x.source === item.source && x.start === item.start)) {
      combined.push(item);
    }
  }
  return combined.slice(0, 4);
}
