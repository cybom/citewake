/** The portable file format intentionally holds only plain text and stable source IDs. */
export const LIMITS = Object.freeze({
  sources: 24,
  claims: 150,
  sourceChars: 350000,
  totalChars: 1200000,
  quote: 1800,
  claim: 1800,
});
export const FORMAT = "citewake/v1";

export class NotebookError extends Error {}
const expect = (condition, message) => {
  if (!condition) throw new NotebookError(message);
};
const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

function field(value, label, max, { optional = false, preserve = false } = {}) {
  if (value == null && optional) return "";
  expect(typeof value === "string", `${label} must be text.`);
  expect(!value.includes("\0"), `${label} contains binary data.`);
  expect(value.length <= max, `${label} is longer than ${max.toLocaleString("en-US")} characters.`);
  expect(optional || value.trim(), `${label} is empty.`);
  return preserve ? value : value.trim();
}

function sourceId(value, label, optional = false) {
  const id = field(value, label, 36, { optional });
  expect(
    (optional && !id) || /^[a-zA-Z][a-zA-Z0-9_.-]{0,35}$/.test(id),
    `${label} must start with a letter. Use letters, numbers, dots, underscores or hyphens.`,
  );
  return id;
}

export function validateClaims(items) {
  expect(
    Array.isArray(items) && items.length <= LIMITS.claims,
    `Expected an array with at most ${LIMITS.claims} claims.`,
  );
  return items.map((item, index) => {
    const prefix = `Claim ${index + 1}`;
    expect(isRecord(item), `${prefix} must be an object.`);
    return {
      claim: field(item.claim, prefix, LIMITS.claim),
      source: sourceId(item.source, prefix + " source ID", true),
      quote: field(item.quote, prefix + " quotation", LIMITS.quote, { optional: true }),
    };
  });
}

export function notebook(data) {
  expect(isRecord(data), "Expected a Citewake notebook object.");
  expect(!data.format || data.format === FORMAT, "Unsupported notebook version.");
  expect(
    Array.isArray(data.sources) && data.sources.length <= LIMITS.sources,
    `Use at most ${LIMITS.sources} sources.`,
  );
  const ids = new Set();
  let total = 0;
  const sources = data.sources.map((src, i) => {
    const label = "Source " + (i + 1);
    expect(isRecord(src), label + " must be an object.");
    const id = sourceId(src.id, label + " ID");
    expect(!ids.has(id), `Duplicate source ID ${id}.`);
    ids.add(id);
    const title = field(src.title, label + " title", 180);
    const text = field(src.text, label + " text", LIMITS.sourceChars, { preserve: true });
    const previous = field(src.previous, label + " previous text", LIMITS.sourceChars, {
      preserve: true,
      optional: true,
    });
    total += text.length + previous.length;
    return { id, title, text, ...(previous && { previous }) };
  });
  expect(total <= LIMITS.totalChars, "Combined source text exceeds 1.2 million characters.");
  return {
    format: FORMAT,
    title: field(data.title, "Notebook title", 160),
    question: field(data.question, "Question", 1500, { optional: true }),
    sources,
    claims: validateClaims(data.claims),
  };
}

export function decodeJson(text) {
  try {
    return JSON.parse(text.replace(/^\uFEFF/, "").trim());
  } catch {
    throw new NotebookError("Invalid JSON. Check quotes, commas and brackets.");
  }
}

export function parseAnswer(text, { allowEmpty = false } = {}) {
  const raw = field(text, "Answer", 600000);
  const fenced = raw.match(/^```(?:json)?\s*([\s\S]+?)\s*```$/i);
  let values;
  if (fenced || (/^[{[]/.test(raw) && !/^\[[a-z][\w.-]*\]\s/i.test(raw))) {
    const parsed = decodeJson(fenced ? fenced[1] : raw);
    values = Array.isArray(parsed) ? parsed : parsed?.claims;
  } else {
    values = raw
      .split(/\r?\n/)
      .filter((l) => l.trim())
      .map((line) => {
        const content = line.trim().replace(/^(?:[-*]|\d+[.)])\s+/, "");
        const hit = content.match(/^\[([a-z][\w.-]*)\]\s+(.+)$/i);
        const rest = hit ? hit[2] : content;
        const cut = rest.indexOf(" :: ");
        const claim = cut === -1 ? rest : rest.slice(0, cut);
        const quote = cut === -1 ? "" : rest.slice(cut + 4);
        return { claim, source: hit?.[1] || "", quote };
      });
  }
  const result = validateClaims(values);
  expect(allowEmpty || result.length > 0, "No claims found in the answer.");
  return result;
}

export function nextId(sources) {
  const ids = new Set(sources.map((s) => s.id));
  let i = 1;
  while (ids.has("S" + i)) i++;
  return "S" + i;
}
