import {
  $,
  node,
  button,
  field,
  dialog,
  confirmButton,
  fileButton,
  feedback,
  download,
  toast,
} from "./ui.js";
import { parseAnswer, decodeJson, nextId, notebook } from "../src/notebook.js";
import { prepare } from "../src/model.js";
import { markdown } from "../src/report.js";

export function editors(state) {
  const { t, apply } = state;
  const close = () => $("dialog").close();
  const cancel = () => button(t("Cancel", "取消"), close, "text");
  const help = (text) => node("p", "help", text);
  const hint = () =>
    help(
      t(
        "Use one line per claim. Start with a source ID in brackets and separate the statement and exact quote with two colons. JSON with a claims array also works. Lines without a quote are flagged.",
        "每行一条，先写方括号中的资料编号。结论和逐字引文之间用空格、两个英文冒号、空格分隔。也可粘贴包含 claims 数组的 JSON。缺少引文的行会被标记。",
      ),
    );
  const placeholder = () =>
    t(
      "[S1] An adult ticket costs $12. :: A single adult ticket costs $12.",
      "[S1] 成人票价为 12 元。 :: 成人单程票价为 12 元。",
    );
  const upload = (cb, multiple = false) =>
    fileButton(t("Choose text files", "选择文本文件"), ".txt,.md,.markdown", cb, multiple);

  function setup(files = []) {
    const title = field(
      t("Notebook title", "笔记标题"),
      files[0]?.name || t("New notebook", "新建笔记"),
      0,
      { required: true, maxLength: 160 },
    );
    const rows = node("div", "source-fields");
    const sourceInputs = [];
    const append = (item = {}) => {
      if (sourceInputs.length >= 24) throw new Error(t("Limit of 24 sources.", "最多添加 24 份资料。"));
      const id = "S" + (sourceInputs.length + 1);
      const group = node("div", "group");
      const name = field(
        id + " · " + t("Source title", "资料名称"),
        item.name || t("Source ", "资料 ") + (sourceInputs.length + 1),
        0,
        { maxLength: 180, required: true },
      );
      const content = field(t("Source text", "资料正文"), item.text || "", 4, {
        placeholder: t("Paste the original passage here.", "在此粘贴原文。"),
        required: true,
      });
      const load = upload(([file]) => {
        name.input.value = file.name;
        content.input.value = file.text;
      });
      group.append(name.wrap, content.wrap, load);
      rows.append(group);
      sourceInputs.push({ id, name: name.input, body: content.input });
    };
    for (const f of files.length ? files : [{}]) append(f);
    const add = button(
      t("Add another source", "再加一份资料"),
      () => {
        try {
          append();
          sourceInputs.at(-1).name.focus();
        } catch (e) {
          feedback(e);
        }
      },
      "text",
      "plus",
    );
    const answer = field(t("Answer to check (optional)", "待核对的回答（选填）"), "", 4, {
      placeholder: placeholder(),
    });
    const submit = () => {
      const sources = sourceInputs.map((s) => ({ id: s.id, title: s.name.value, text: s.body.value }));
      const claims = answer.input.value.trim() ? parseAnswer(answer.input.value) : [];
      apply({ title: title.input.value, sources, claims });
    };
    dialog(
      t("Start an audit", "新建核对"),
      [title.wrap, rows, add, answer.wrap, hint()],
      [cancel(), confirmButton(t("Open notebook", "打开笔记"))],
      submit,
    );
  }

  function open() {
    const json = fileButton(t("Choose notebook JSON", "选择 JSON 笔记"), ".json", ([file]) =>
      apply(notebook(decodeJson(file.text))),
    );
    const texts = upload((files) => setup(files), true);
    const area = field(t("Or paste a notebook", "或粘贴笔记 JSON"), "", 6, {
      placeholder: '{"title":"…","sources":[…],"claims":[…]}',
      required: true,
    });
    dialog(
      t("Open a local file", "打开本地文件"),
      [
        help(
          t(
            "Open a saved notebook or start with UTF-8 text and Markdown files. Files stay in this tab.",
            "可打开保存的笔记，也可选择 UTF-8 文本或 Markdown 文件。文件仅在当前标签页中处理。",
          ),
        ),
        json,
        texts,
        area.wrap,
      ],
      [cancel(), confirmButton(t("Open pasted JSON", "打开粘贴的 JSON"))],
      () => apply(notebook(decodeJson(area.input.value))),
    );
  }
  function rename(current) {
    const name = field(t("Title", "标题"), state.book.title, 0, { maxLength: 160, required: true });
    dialog(
      t("Rename notebook", "修改笔记标题"),
      [name.wrap],
      [cancel(), confirmButton(t("Save", "保存"))],
      () => apply({ ...state.book, title: name.input.value }, { claim: current }),
    );
  }

  function editClaim(index = -1, replacement = null) {
    const data = state.book;
    const existing = data.claims[index];
    const item = replacement || existing || { claim: "", source: data.sources[0]?.id || "", quote: "" };
    const claim = field(t("Statement", "结论"), item.claim, 3, { maxLength: 1800, required: true });
    const source = node("select");
    source.add(new Option(t("No source", "无来源"), ""));
    if (item.source && !data.sources.some((s) => s.id === item.source))
      source.add(new Option(item.source, item.source));
    for (const s of data.sources) source.add(new Option(s.id + " · " + s.title, s.id));
    source.value = item.source;
    const label = node("label", "field", t("Cited source", "引用来源"));
    label.append(source);
    const quote = field(t("Exact quotation", "逐字引文"), item.quote, 4, { maxLength: 1800 });
    const buttons = [cancel(), confirmButton(t("Save & check", "保存并核对"))];
    if (existing)
      buttons.unshift(
        button(
          t("Remove", "移除"),
          () => {
            apply({ ...data, claims: data.claims.filter((_, i) => i !== index) }, { claim: index });
          },
          "text danger first",
          "trash",
        ),
      );
    const note =
      replacement && existing
        ? help(
            t(
              "The quote has been filled in. Check the statement above and edit it yourself if its meaning changed.",
              "已填入建议引文。请检查上方结论，若意思有变请自行修改。",
            ),
          )
        : help(
            t(
              "An exact match locates wording. Read the full source to assess meaning.",
              "文字匹配用于定位引文。请结合完整资料判断结论。",
            ),
          );
    dialog(
      replacement && existing
        ? t("Review replacement", "复核替换内容")
        : existing
          ? t("Edit claim", "编辑结论")
          : t("Add claim", "添加结论"),
      [claim.wrap, label, quote.wrap, note],
      buttons,
      () => {
        const claims = data.claims.slice(),
          pos = existing ? index : claims.length;
        claims[pos] = { claim: claim.input.value, source: source.value, quote: quote.input.value };
        apply({ ...data, claims }, { claim: pos });
      },
    );
  }

  function editSource(index = -1, revision = false) {
    const data = state.book;
    const src = data.sources[index] || { id: nextId(data.sources), title: "", text: "" };
    const title = field(t("Source title", "资料标题"), src.title, 0, { required: true, maxLength: 180 });
    const current = field(t("Current edition", "目前版本"), revision ? "" : src.text, 8, {
      required: true,
      placeholder: t("Paste the new edition.", "粘贴新版正文。"),
    });
    const previous = field(
      t("Previous edition (optional)", "上一个版本（选填）"),
      revision ? src.text : src.previous || "",
      5,
    );
    const file = upload(([f]) => {
      current.input.value = f.text;
      if (!title.input.value) title.input.value = f.name;
    });
    dialog(
      src.id +
        " · " +
        (revision
          ? t("New edition", "更新版本")
          : index >= 0
            ? t("Edit source", "编辑资料")
            : t("Add source", "新增资料")),
      [
        title.wrap,
        current.wrap,
        file,
        previous.wrap,
        help(
          t(
            "Claims retain the same source ID. A notebook keeps one previous edition per source. Export first to preserve older history.",
            "结论会保留原有来源编号。每份资料保留一个旧版。如需更早的历史，请先导出。",
          ),
        ),
      ],
      [cancel(), confirmButton(t("Save & recheck", "保存并重新核对"))],
      () => {
        const sources = data.sources.slice();
        const pos = index >= 0 ? index : sources.length;
        sources[pos] = {
          id: src.id,
          title: title.input.value,
          text: current.input.value,
          previous: previous.input.value,
        };
        apply({ ...data, sources }, { source: data.claims.length ? -1 : pos });
      },
    );
  }

  function answer(question = state.book.question) {
    const area = field(t("Answer or claims JSON", "回答或结论 JSON"), "", 10, {
      placeholder: placeholder(),
      required: true,
    });
    const replace = node("input");
    replace.type = "checkbox";
    const label = node("label", "check");
    label.append(replace, t("Replace existing claims", "替换当前全部结论"));
    const data = state.book;
    dialog(
      t("Paste an answer", "粘贴回答"),
      [hint(), area.wrap, label],
      [cancel(), confirmButton(t("Check answer", "核对回答"))],
      () => {
        const start = replace.checked ? [] : data.claims;
        apply(
          { ...data, question, claims: [...start, ...parseAnswer(area.input.value)] },
          { claim: start.length },
        );
      },
    );
  }

  function prompt() {
    const question = field(t("Question", "问题"), state.book.question, 2, {
      maxLength: 1500,
      required: true,
    });
    const output = field(t("Prompt preview", "提示词预览"), "", 10, { readOnly: true });
    const note = help(
      t(
        "Searches current source sentences locally. Review the selected passages before sending this prompt to your own model. No API calls are made by this page.",
        "仅在本地检索当前版原文。复制给你的模型前，请复核所选段落。本页不会调用模型。",
      ),
    );
    const copy = button(
      t("Copy prompt", "复制提示词"),
      async () => {
        try {
          await navigator.clipboard.writeText(output.input.value);
          copy.textContent = t("Copied", "已复制");
        } catch {
          output.input.select();
          feedback(new Error(t("Press Ctrl/Cmd+C to copy.", "请按 Ctrl/Cmd+C 复制。")));
        }
      },
      "main",
      "clipboard",
    );
    const paste = button(t("Paste response", "粘贴回复"), () => answer(question.input.value));
    const refresh = () => {
      $("error").textContent = "";
      try {
        output.input.value = prepare(state.book, question.input.value, 6, state.index).prompt;
        copy.disabled = false;
        paste.disabled = false;
      } catch (e) {
        output.input.value = "";
        copy.disabled = true;
        paste.disabled = true;
        if (question.input.value.trim()) feedback(e);
      }
    };
    question.input.oninput = () => {
      copy.textContent = t("Copy prompt", "复制提示词");
      refresh();
    };
    dialog(
      t("Build a grounded prompt", "根据原文生成提示词"),
      [question.wrap, note, output.wrap],
      [paste, copy],
    );
    refresh();
  }
  function exportData() {
    const save = (key, value, type) => {
      download(value, "citewake." + key, type);
      close();
      toast(t("Export prepared", "导出文件已生成"));
    };
    dialog(
      t("Export notebook", "导出笔记"),
      [
        help(
          t(
            "Notebook JSON includes complete source texts and previous editions. Keep it private. Reopen it here to continue editing.",
            "笔记 JSON 包含完整资料和旧版，请妥善保存。重新打开它可以继续编辑。",
          ),
        ),
        button(
          t("Save editable notebook", "保存可编辑笔记"),
          () => save("ledger.json", JSON.stringify(state.book, null, 2), "application/json"),
          "main",
          "export",
        ),
        help(
          t(
            "Audit reports include claims, quotations, line numbers and suggested passages. Check for private details before sharing.",
            "核对报告包含结论、引文、行号和建议段落。分享前请检查敏感内容。",
          ),
        ),
        button(
          t("Markdown report", "Markdown 报告"),
          () => save("report.md", markdown(state.review, state.zh), "text/markdown"),
          "",
          "page",
        ),
        button(
          t("JSON report", "JSON 报告"),
          () => save("report.json", JSON.stringify(state.review, null, 2), "application/json"),
          "",
          "page",
        ),
      ],
      [cancel()],
    );
  }

  function guide() {
    const items = [
      t(
        "Start with New audit. Paste a source or open text files. Assign each claim a source ID and a direct quotation.",
        "点击新建核对，粘贴资料或打开文本文件。每条结论都可以指定资料编号和原文引文。",
      ),
      t(
        "Try Build prompt to retrieve source sentences, copy the prompt to a model of your choice, then paste its JSON answer.",
        "选择生成提示词，在本地检索原句。复制到你选择的模型，再粘贴它的 JSON 回答。",
      ),
      t(
        "Located means a single matching passage after typography and whitespace normalization. A quote can still be misleading. Numbers, negation and uncertainty are heuristic warnings.",
        "已定位表示排版与空格规范化后找到唯一引文。数字、否定和不确定性只做启发式筛查，请自行判断语义。",
      ),
      t(
        "Open Sources → New edition to compare revisions. A suggested passage needs human confirmation. Only one previous edition is retained.",
        "通过资料 → 更新版本比对修订。建议段落需要人工确认，每份资料只能保留一个旧版。",
      ),
      t(
        "Edits live in memory. Export a notebook before closing the tab. Undo restores up to 12 edits during this session.",
        "编辑内容仅保存在内存中。关闭标签页前请导出笔记。本次会话最多可撤销 12 步。",
      ),
    ];
    const list = node("ol", "help");
    for (const line of items) list.append(node("li", "", line));
    dialog(
      t("How Citewake works", "如何使用 Citewake"),
      [list],
      [button(t("Got it", "知道了"), close, "main")],
    );
  }
  return {
    open,
    setup,
    rename,
    editClaim,
    editSource,
    answer: () => answer(),
    prompt,
    export: exportData,
    help: guide,
  };
}
