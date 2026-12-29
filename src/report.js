/** Labels are shared by the browser, the downloadable record and the CLI. */
const names = {
  anchored: ["Located", "已定位"],
  changed: ["Source changed", "原文已更新"],
  review: ["Check claim", "核对结论"],
  elsewhere: ["Wrong source", "来源不符"],
  missing: ["Not found", "未找到"],
  multiple: ["Ambiguous", "多处匹配"],
};
const explanations = {
  question: [
    "This looks like a question, not an answer. Rewrite it as a factual statement.",
    "这段文字疑似重复提问。请改为明确作答的陈述句。",
  ],
  short: ["This quote is too short to be a reliable anchor.", "这段引文太短，难以可靠定位。"],
  quantity: [
    "The quote does not contain this number with its stated unit",
    "引文没有这个数字或对应单位",
  ],
  polarity: [
    "Check the negation. The claim and source sentence may say opposite things.",
    "请检查否定词。结论和完整原句的意思可能相反。",
  ],
  clipped: [
    "A negation in the complete sentence is outside the quote.",
    "完整原句中的否定词被截在了引文之外。",
  ],
  overlap: [
    "No significant words overlap. Inspect the meaning or translation.",
    "没有明显重合的词语。请检查语义或翻译。",
  ],
  certainty: [
    "The source is tentative. The claim may sound more certain.",
    "原句保留了不确定性，结论可能过于肯定。",
  ],
  noQuote: ["Add a verbatim passage to check this claim.", "请添加逐字引文，再核对这条结论。"],
  multiple: [
    "This quote occurs more than once. Include more surrounding words.",
    "这段文字多次出现。请补充前后文以便唯一定位。",
  ],
  changed: [
    "The quote matches an earlier edition only. Check the suggested replacement before using it.",
    "引文仅在旧版中匹配。请先核对建议的新段落，再决定是否采用。",
  ],
  elsewhere: [
    "The exact quote occurs in a different source. Check the attribution.",
    "这段引文出现在另一份资料里。请核对来源。",
  ],
  sourceId: ["Missing or unknown source ID", "来源编号缺失或未知"],
  notFound: [
    "No exact match in the current sources. Suggestions are search results, not verified quotes.",
    "当前资料中未找到原文。候选段落来自搜索，尚未验证。",
  ],
  anchored: [
    "One matching passage. Read the surrounding text to judge whether it supports the claim.",
    "找到一处匹配。请阅读上下文，判断它是否支持结论。",
  ],
  moved: ["The passage moved to another line in this edition.", "本版中的引文行号已改变。"],
};
export const statusName = (status, zh = false) => names[status]?.[zh ? 1 : 0] ?? status;
export function explain({ code, detail }, zh = false) {
  const text = explanations[code]?.[zh ? 1 : 0] ?? code;
  return detail ? text + " · " + detail : text;
}
export function locationLabel(hit) {
  const page = hit.page ? `p.${hit.page}${hit.endPage === hit.page ? "" : "–" + hit.endPage} · ` : "";
  return `${hit.source} · ${page}L${hit.line}${hit.endLine === hit.line ? "" : "–" + hit.endLine}`;
}

const md = (text) =>
  String(text)
    .replace(/[\r\n]+/g, " ")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replace(/([\\`*_{}[\]()#+!|~])/g, "\\$1");
export function markdown(report, zh = false) {
  const t = (a, b) => (zh ? b : a);
  const rows = [
    "# " + md(report.title),
    "",
    `**${report.total} ${t("claims", "条结论")} · ${report.needsReview} ${t("need review", "条待复核")}**`,
    "",
    t(
      "A located quote establishes a text match only. Check the source and meaning before publication.",
      "引文定位只确认文本匹配。发布前请复核资料和语义。",
    ),
    "",
  ];
  for (const [i, r] of report.results.entries()) {
    rows.push(
      `## ${i + 1}. ${md(r.item.claim)}`,
      "",
      `**${statusName(r.status, zh)}** · ${md(r.item.source || "—")}`,
      "",
      "> " + md(r.item.quote || "—"),
      "",
    );
    for (const f of r.flags) rows.push("- " + md(explain(f, zh)));
    if (r.moved) rows.push("- " + explain({ code: "moved" }, zh));
    for (const [name, hits] of [
      [t("Located", "原文"), r.matches],
      [t("Previous edition", "旧版"), r.previous],
      [t("Other source", "其他来源"), r.alternatives],
      [t("Search suggestion", "搜索建议"), r.alternatives.length ? [] : r.candidates.slice(0, 1)],
    ])
      for (const h of hits) rows.push(`- ${name} · ${locationLabel(h)} — ${md(h.text)}`);
    rows.push("");
  }
  return rows.join("\n");
}
