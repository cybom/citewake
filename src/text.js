/** Normalize for lookup while retaining a map back to the original UTF-16 offsets. */
const substitutions = new Map([
  ["“", '"'],
  ["”", '"'],
  ["‘", "'"],
  ["’", "'"],
  ["‐", "-"],
  ["‑", "-"],
  ["\u00ad", ""],
  ["\u200b", ""],
  ["\ufeff", ""],
]);

export function normalize(raw, offsets = false) {
  let value = "",
    space = false;
  const starts = offsets ? [] : null,
    ends = offsets ? [] : null;
  for (const m of raw.matchAll(/\P{M}\p{M}*|\p{M}+/gu)) {
    const grapheme = m[0];
    const original =
      grapheme.length === 1 && grapheme.charCodeAt(0) < 128 ? grapheme : grapheme.normalize("NFKC");
    for (const ch of original) {
      let token = substitutions.get(ch) ?? ch;
      if (!token) continue;
      if (/\s/u.test(token)) {
        if (!value || space) {
          if (ends?.length) ends[ends.length - 1] = m.index + grapheme.length;
          continue;
        }
        token = " ";
      }
      space = token === " ";
      value += token;
      if (starts)
        for (let i = 0; i < token.length; i++) {
          starts.push(m.index);
          ends.push(m.index + grapheme.length);
        }
    }
  }
  if (space) {
    value = value.slice(0, -1);
    starts?.pop();
    ends?.pop();
  }
  return { value, starts, ends };
}

export const clean = (raw) => normalize(raw).value;

export function lineStarts(text) {
  const starts = [0];
  for (const m of text.matchAll(/\r\n?|\n/g)) starts.push(m.index + m[0].length);
  return starts;
}

function lineAt(starts, at) {
  let lo = 0,
    hi = starts.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (starts[mid] <= at) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export function passage(doc, start, end) {
  return {
    source: doc.id,
    start,
    end,
    ...(doc.pages.length > 1 && {
      page: lineAt(doc.pages, start),
      endPage: lineAt(doc.pages, Math.max(start, end - 1)),
    }),
    line: lineAt(doc.lines, start),
    endLine: lineAt(doc.lines, Math.max(start, end - 1)),
    text: doc.text.slice(start, end),
  };
}

const latin = (c) => !!c && /[\p{Script=Latin}\p{N}_]/u.test(c);
export function findQuote(doc, needle, limit = 4) {
  if (!needle) return [];
  const { value, starts, ends } = doc.map;
  let pos = 0;
  const hits = [];
  while (pos < value.length && hits.length < limit) {
    const at = value.indexOf(needle, pos);
    if (at === -1) break;
    const to = at + needle.length;
    // Reject partial words, digits and partial expansions of ligatures.
    const cutsWord =
      (latin(value[at - 1]) && latin(value[at])) || (latin(value[to - 1]) && latin(value[to]));
    const cutsGlyph = starts[at] === starts[at - 1] || ends[to - 1] === ends[to];
    const cutsNumber =
      /\d[.,:]\d/u.test(value.slice(Math.max(0, at - 2), at + 1)) ||
      /\d[.,:]\d/u.test(value.slice(to - 1, to + 2));
    if (!cutsWord && !cutsGlyph && !cutsNumber) {
      hits.push(passage(doc, starts[at], ends[to - 1]));
    }
    pos = at + 1;
  }
  return hits;
}

export function tokenize(text) {
  const tokens = [];
  const folded = text.normalize("NFKC").toLowerCase();
  for (const [word] of folded.matchAll(
    /\p{Script=Han}+|(?:(?!\p{Script=Han})[\p{L}\p{M}])+|[0-9]+(?:[.,:][0-9]+)*%?/gu,
  )) {
    if (/\p{Script=Han}/u.test(word)) {
      const han = Array.from(word);
      if (han.length === 1) tokens.push(word);
      for (let i = 0; i < han.length - 1; i++) tokens.push(han[i] + han[i + 1]);
    } else if (!/^(?:a|an|of|the|at|in|is|are|for|to|and|by|does|on|it)$/.test(word)) {
      tokens.push(word);
    }
  }
  return tokens;
}

/** Split at line and sentence boundaries. Avoid chopping decimals or times. */
export function sentences(raw) {
  const spans = [];
  const push = (a, b) => {
    while (a < b && /\s/.test(raw[a])) a++;
    while (b > a && /\s/.test(raw[b - 1])) b--;
    if (a < b) spans.push([a, b]);
    if (spans.length > 30000) throw new RangeError("More than 30,000 passages. Split the source first.");
  };
  let start = 0;
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    if (
      /[\n\r\f。！？!?]/u.test(c) ||
      (c === "." && (!raw[i + 1] || /\s/.test(raw[i + 1]))) ||
      i - start >= 720
    ) {
      if (i - start >= 720 && /[\uD800-\uDBFF]/.test(c)) i++;
      push(start, i + 1);
      start = i + 1;
    }
  }
  push(start, raw.length);
  return spans;
}

export function documentIndex(id, text) {
  const pages = [0];
  for (const m of text.matchAll(/\f/g)) pages.push(m.index + 1);
  return {
    id,
    text,
    pages,
    map: normalize(text, true),
    lines: lineStarts(text),
    spans: sentences(text),
  };
}

/** A short side-by-side diff intended for quotations. Bound the LCS table. */
export function wordDiff(before, after) {
  const split = (t) => t.match(/\p{Script=Han}|[\p{Script=Latin}\p{M}]+|\d+(?:[.:]\d+)?|\s+|./gu) ?? [];
  const a = split(before),
    b = split(after);
  if (a.length * b.length > 160000)
    return [
      { op: "remove", text: before },
      { op: "add", text: after },
    ];
  const size = b.length + 1;
  const cells = new Uint16Array((a.length + 1) * size);
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--) {
      const n = i * size + j;
      cells[n] = a[i] === b[j] ? cells[n + size + 1] + 1 : Math.max(cells[n + 1], cells[n + size]);
    }
  const parts = [];
  function push(op, t) {
    if (parts.at(-1)?.op === op) parts.at(-1).text += t;
    else parts.push({ op, text: t });
  }
  let i = 0,
    j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      push("keep", a[i++]);
      j++;
    } else if (j >= b.length || (i < a.length && cells[(i + 1) * size + j] >= cells[i * size + j + 1]))
      push("remove", a[i++]);
    else push("add", b[j++]);
  }
  return parts;
}
