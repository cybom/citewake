import { sample } from "../src/sample.js";
import { audit } from "../src/audit.js";
import { wordDiff } from "../src/text.js";
import { indexSources } from "../src/search.js";
import { notebook } from "../src/notebook.js";
import { explain, locationLabel, statusName } from "../src/report.js";
import { $, node, icon, button, localize, toast } from "./ui.js";
import { editors } from "./editors.js";

let zh = location.hash === "#zh";
const t = (en, cn) => (zh ? cn : en);
let book = sample(zh ? "zh" : "en"),
  index,
  review;
let current = 0,
  selectedSource = 0,
  issuesOnly = false,
  showSources = false,
  example = true;
const history = [];
const ui = editors({
  t,
  get zh() {
    return zh;
  },
  get book() {
    return book;
  },
  get review() {
    return review;
  },
  get index() {
    return index;
  },
  apply,
});

function apply(next, { claim = 0, source = -1, demo = false, undo = false } = {}) {
  const clean = notebook(next);
  const freshIndex = indexSources(clean.sources);
  const checked = audit(clean, freshIndex);
  if (!undo) {
    history.push({ book, current, selectedSource, showSources, example });
    if (history.length > 12) history.shift();
  }
  book = clean;
  review = checked;
  index = freshIndex;
  current = Math.min(Math.max(0, claim), Math.max(0, book.claims.length - 1));
  selectedSource = Math.min(Math.max(0, source), Math.max(0, book.sources.length - 1));
  showSources = source >= 0 || (!book.claims.length && book.sources.length > 0);
  example = demo;
  issuesOnly = false;
  $("search").value = "";
  $("search-box").hidden = true;
  $("dialog").close();
  render();
}

function titleBar() {
  localize(zh);
  $("mode").textContent = example ? t("Sample notebook", "示例笔记") : t("Local notebook", "本地笔记");
  $("title").textContent = book.title;
  $("title").title = book.title;
  $("summary").textContent = t(
    `${book.sources.length} sources   ·   ${review.counts.anchored} located   ·   ${review.needsReview} to review`,
    `${book.sources.length} 份资料   ·   ${review.counts.anchored} 条已定位   ·   ${review.needsReview} 条待复核`,
  );
  $("undo").disabled = !history.length;
  $("prompt").disabled = !book.sources.length;
  $("search").placeholder = t("Search claims and quotes…", "搜索结论与引文…");
}

const symbol = {
  anchored: "ok",
  changed: "compare",
  elsewhere: "link",
  multiple: "quote",
  review: "alert",
  missing: "dot",
};
function badge(status) {
  const tag = node("span", "badge " + status);
  tag.append(icon(symbol[status]), statusName(status, zh));
  return tag;
}
function choose(i) {
  if (showSources) selectedSource = i;
  else current = i;
  renderList();
  renderDetail();
  const row = $("list").querySelector('[aria-pressed="true"]');
  if (row) {
    row.focus({ preventScroll: true });
    if (innerWidth > 800) row.scrollIntoView({ block: "nearest" });
  }
  if (innerWidth <= 800) $("evidence").scrollIntoView({ block: "start" });
}
function filtered() {
  if (showSources) return book.sources.map((_, i) => i);
  const query = $("search").value.trim().toLowerCase();
  return review.results.flatMap((r, i) => {
    if (issuesOnly && r.status === "anchored") return [];
    if (query && ![r.item.claim, r.item.quote, r.item.source].join(" ").toLowerCase().includes(query))
      return [];
    return [i];
  });
}
function renderList() {
  for (const [name, length, active] of [
    ["claims", book.claims.length, !showSources],
    ["sources", book.sources.length, showSources],
  ]) {
    const tab = $(name + "-tab");
    tab.replaceChildren(
      name === "claims" ? t("Claims", "结论") : t("Sources", "资料"),
      node("span", "counter", length),
    );
    tab.setAttribute("aria-pressed", active);
  }
  $("filters").hidden = showSources;
  if (showSources) $("search-box").hidden = true;
  $("all").textContent = t("All", "全部") + " " + review.total;
  $("issues").textContent = t("Needs review", "待复核") + " " + review.needsReview;
  $("all").setAttribute("aria-pressed", !issuesOnly);
  $("issues").setAttribute("aria-pressed", issuesOnly);
  const list = $("list"),
    y = list.scrollTop;
  list.replaceChildren();
  for (const i of filtered()) {
    const item = button("", () => choose(i), "item");
    item.setAttribute("aria-pressed", i === (showSources ? selectedSource : current));
    const detail = node("span", "row-copy");
    if (showSources) {
      const src = book.sources[i];
      item.append(icon("page"));
      detail.append(
        node("strong", "", src.title),
        node(
          "span",
          "minor",
          src.id +
            "  ·  " +
            src.text.length +
            t(" characters", " 个字符") +
            (src.previous ? t(" · 2 editions", " · 2 个版本") : ""),
        ),
      );
    } else {
      const r = review.results[i];
      item.append(node("span", "serial", String(i + 1).padStart(2, "0")));
      const meta = node("span", "item-meta");
      meta.append(badge(r.status), node("span", "source-id", r.item.source || "—"));
      detail.append(node("strong", "", r.item.claim), meta);
    }
    item.append(detail, icon("next"));
    list.append(item);
  }
  if (!list.childElementCount)
    list.append(
      node(
        "p",
        "empty",
        t("Nothing here. Change filters or add an item.", "暂无内容。切换筛选条件或添加条目。"),
      ),
    );
  list.scrollTop = y;
}
function sourceHeader(id, hit) {
  const i = book.sources.findIndex((s) => s.id === id);
  const header = node("div", "origin");
  header.append(
    icon("page"),
    node("strong", "", i >= 0 ? book.sources[i].title : t("Unassigned", "未指定来源")),
  );
  header.append(node("span", "source-id", hit ? locationLabel(hit) : id || "—"));
  if (i >= 0) {
    const btn = button(
      t("View source", "查看全文"),
      () => {
        showSources = true;
        choose(i);
      },
      "text push",
    );
    btn.append(icon("arrow"));
    header.append(btn);
  }
  return header;
}
function adjacent(panel, hit, doc, full = false) {
  let start = 0,
    end = doc.text.length;
  if (!full) {
    start = Math.max(0, hit.start - 120);
    end = Math.min(doc.text.length, hit.end + 150);
    const nl = doc.text.lastIndexOf("\n\n", hit.start);
    if (nl >= 0) start = Math.max(start, nl + 2);
  }
  const p = node("p", "passage" + (full ? " full" : ""));
  p.append(
    (start > 0 ? "… " : "") + doc.text.slice(start, hit.start),
    node("mark", "", doc.text.slice(hit.start, hit.end)),
    doc.text.slice(hit.end, end) + (end < doc.text.length ? " …" : ""),
  );
  panel.append(p);
}
function chooseHit(hit) {
  const replacement = { ...book.claims[current], quote: hit.text, source: hit.source };
  ui.editClaim(current, replacement);
}
function candidateRow(hit) {
  const row = node("div", "suggestion");
  const top = node("div", "origin");
  top.append(
    node("span", "source-id", locationLabel(hit)),
    node("strong", "", book.sources.find((s) => s.id === hit.source)?.title),
  );
  if (hit.text.length <= 1800)
    top.append(button(t("Use passage", "采用段落"), () => chooseHit(hit), "small push"));
  row.append(top, node("p", "", hit.text));
  return row;
}
function compare(result, box) {
  const old = result.previous[0];
  const next = result.candidates.find((h) => h.source === old.source);
  box.append(sourceHeader(old.source, null));
  if (!next) {
    box.append(node("blockquote", "", old.text));
    return;
  }
  const diff = wordDiff(old.text, next.text);
  for (const before of [true, false]) {
    const row = node("div", "version " + (before ? "before" : "after"));
    const label = node("div", "eyeline");
    label.append(
      icon(before ? "undo" : "page"),
      before ? t("Previous edition", "上一版") : t("Current · suggested match", "当前版 · 建议段落"),
      node(
        "span",
        "line-no",
        locationLabel(before ? old : next)
          .split(" · ")
          .slice(1)
          .join(" · "),
      ),
    );
    const body = node("p");
    for (const part of diff) {
      if (part.op === "keep") body.append(part.text);
      else if (part.op === (before ? "remove" : "add"))
        body.append(node(before ? "del" : "ins", "", part.text));
    }
    row.append(label, body);
    box.append(row);
  }
  const actions = node("div", "row-actions");
  actions.append(
    button(t("Review replacement", "复核并替换"), () => chooseHit(next), "outline", "compare"),
  );
  box.append(actions);
}
function nav(ids, selected) {
  const bar = node("div", "detail-top");
  bar.append(
    node("div", "eyeline", showSources ? t("Source reader", "阅读资料") : t("Evidence", "证据核对")),
  );
  const pos = ids.indexOf(selected);
  bar.append(node("span", "muted push", `${pos + 1} / ${ids.length}`));
  for (const n of [-1, 1]) {
    const btn = button(
      n < 0 ? t("Previous", "上一条") : t("Next", "下一条"),
      () => choose(ids[pos + n]),
      "square",
      n < 0 ? "prev" : "next",
    );
    btn.disabled = pos + n < 0 || pos + n >= ids.length;
    bar.append(btn);
  }
  return bar;
}
function renderDetail() {
  const host = $("evidence"),
    ids = filtered();
  host.replaceChildren();
  if (!ids.length) {
    const block = node("div", "blank");
    block.append(
      icon("quote"),
      node("h2", "", t("No items in this view", "当前视图没有条目")),
      node("p", "muted", t("Clear your filters or add another item.", "清除筛选条件或添加条目。")),
      button(t("Show everything", "查看全部"), () => {
        issuesOnly = false;
        $("search").value = "";
        render();
      }),
    );
    host.append(block);
    return;
  }
  const pos = showSources ? selectedSource : current;
  host.append(nav(ids, pos));
  const panel = node("div", "paper");
  host.append(panel);
  if (showSources) {
    const src = book.sources[selectedSource];
    const hit = review.results[current]?.matches.find((h) => h.source === src.id);
    panel.append(node("h2", "", src.title));
    const actions = node("div", "origin");
    actions.append(
      node("span", "source-id", src.id),
      button(t("Edit source", "编辑资料"), () => ui.editSource(selectedSource), "text push", "pen"),
      button(
        t("New edition", "更新版本"),
        () => ui.editSource(selectedSource, true),
        "small",
        "compare",
      ),
    );
    panel.append(actions);
    const pick = node("div", "source-choice");
    const use = button(
      t("Quote selection", "引用选区"),
      () => {
        const text = use.dataset.quote;
        if (text) ui.editClaim(-1, { source: src.id, quote: text, claim: "" });
      },
      "small",
      "quote",
    );
    use.disabled = true;
    pick.append(
      use,
      t("Select text in this edition to start a claim.", "在当前版本中选取一段文字，即可添加结论。"),
    );
    panel.append(pick);
    if (hit) adjacent(panel, hit, index.docs.get(src.id), true);
    else panel.append(node("p", "passage full", src.text));
    const sourceText = panel.querySelector(".full");
    const readSelection = () => {
      const selection = getSelection();
      const text =
        selection &&
        sourceText.contains(selection.anchorNode) &&
        sourceText.contains(selection.focusNode)
          ? selection.toString().trim()
          : "";
      use.dataset.quote = text;
      use.disabled = !text || text.length > 1800;
      if (text.length > 1800) toast(t("Select up to 1,800 characters.", "最多选择 1,800 个字符。"));
    };
    sourceText.tabIndex = 0;
    sourceText.onpointerup = readSelection;
    sourceText.onkeyup = readSelection;
    sourceText.ontouchend = () => requestAnimationFrame(readSelection);
    if (src.previous) {
      const old = node("details");
      old.append(
        node("summary", "", t("Previous edition", "上一版")),
        node("p", "passage full", src.previous),
      );
      panel.append(old);
    }
    return;
  }
  const r = review.results[current];
  const status = node("div", "claim-status");
  status.append(
    badge(r.status),
    button(t("Edit claim", "编辑结论"), () => ui.editClaim(current), "text push", "pen"),
  );
  panel.append(status, node("h2", "claim-text", r.item.claim));
  const flags = r.flags.length ? r.flags : [{ code: "anchored" }];
  for (const warning of flags) panel.append(node("p", "reason", explain(warning, zh)));
  if (r.moved) panel.append(node("p", "reason", explain({ code: "moved" }, zh)));
  const receipt = node("div", "receipt");
  if (r.status === "changed") compare(r, receipt);
  else if (r.matches.length) {
    const hit = r.matches[0];
    receipt.append(sourceHeader(hit.source, hit));
    adjacent(receipt, hit, index.docs.get(hit.source));
    if (r.matches.length > 1) {
      receipt.append(
        node(
          "p",
          "muted",
          t("Matching lines", "匹配行") + "  " + r.matches.map((h) => "L" + h.line).join(", "),
        ),
      );
    }
  } else {
    if (r.item.quote) receipt.append(node("blockquote", "", r.item.quote));
    const candidates = r.alternatives.length ? r.alternatives : r.candidates;
    if (candidates.length)
      receipt.append(
        node(
          "div",
          "eyeline",
          r.alternatives.length
            ? t("Found elsewhere", "出现在其他资料")
            : t("Possible passages", "候选段落"),
        ),
      );
    for (const hit of candidates) receipt.append(candidateRow(hit));
  }
  panel.append(receipt);
  const foot = node("div", "detail-foot");
  foot.append(
    icon("dot"),
    node(
      "span",
      "",
      t(
        "Text matches do not establish factual accuracy.",
        "匹配引文仅能确定文字出处，仍须核对事实与语义。",
      ),
    ),
  );
  host.append(foot);
}
function render() {
  titleBar();
  const ids = filtered();
  if (ids.length && !ids.includes(current) && !showSources) current = ids[0];
  if (ids.length && !ids.includes(selectedSource) && showSources) selectedSource = ids[0];
  renderList();
  renderDetail();
}
function filter(value) {
  issuesOnly = value;
  render();
  $("list").scrollTop = 0;
}
$("new").onclick = () => ui.setup();
$("open").onclick = ui.open;
$("language").onclick = () => {
  zh = !zh;
  if (example) {
    book = sample(zh ? "zh" : "en");
    index = indexSources(book.sources);
    review = audit(book, index);
  }
  render();
};
$("guide").onclick = ui.help;
$("mobile-guide").onclick = ui.help;
$("sample").onclick = () => apply(sample(zh ? "zh" : "en"), { demo: true });
$("rename").onclick = () => ui.rename(current);
$("add").onclick = () => (showSources ? ui.editSource() : ui.editClaim());
$("answer").onclick = ui.answer;
$("prompt").onclick = ui.prompt;
$("export").onclick = ui.export;
$("claims-tab").onclick = () => {
  showSources = false;
  render();
};
$("sources-tab").onclick = () => {
  showSources = true;
  $("search").value = "";
  render();
};
$("search-toggle").onclick = () => {
  $("search-box").hidden = !$("search-box").hidden;
  $("search").value = "";
  render();
  if (!$("search-box").hidden) $("search").focus();
};
$("search").oninput = () => {
  render();
  $("list").scrollTop = 0;
};
$("issues").onclick = () => filter(true);
$("all").onclick = () => filter(false);
$("undo").onclick = () => {
  const prev = history.pop();
  if (prev)
    apply(prev.book, {
      claim: prev.current,
      source: prev.showSources ? prev.selectedSource : -1,
      demo: prev.example,
      undo: true,
    });
  toast(t("Edit undone", "已撤销"));
};
apply(book, { demo: true, undo: true });
