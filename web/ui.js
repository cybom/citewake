const paths = {
  folder: "M3 6V5h7l2 2h9v12H3ZM3 10h18",
  plus: "M5 12h14M12 5v14",
  pen: "m5 15 11-11a2 2 0 0 1 3 3L8 18l-5 2zM14 6l4 4",
  export: "M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5",
  undo: "M9 5l-6 6 6 6M4 11h10q7 0 7 8",
  search: "M16 16l5 5M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0",
  clipboard: "M8 5H4v16h16V5h-4M8 3h8v5H8ZM8 12h8m-8 4h5",
  spark: "M10 3q1 9 8 9-7 0-8 9-1-9-8-9 7 0 8-9ZM19 2v6m-3-3h6",
  lock: "M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 5v2",
  x: "M6 6l12 12M6 18 18 6",
  arrow: "M5 12h14m-6-6 6 6-6 6",
  prev: "m14 6-6 6 6 6",
  next: "m10 6 6 6-6 6",
  page: "M5 3h10l4 5v13H5zM14 3v6h5M9 13h6m-6 4h5",
  compare: "M3 7h16l-4-4M21 17H5l4 4",
  alert: "M12 3 2 20h20zM12 9v4m0 3v.5",
  ok: "m5 12 4 4L19 6",
  dot: "M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 8v5m0 3v.1",
  quote: "M4 10h6v6q0 4-5 5M10 16H4ZM14 10h6v6q0 4-5 5m5-5h-6Z",
  link: "m10 7 2-2a5 5 0 1 1 7 7l-2 2M7 10l-2 2a5 5 0 0 0 7 7l2-2m-6-1 8-8",
  trash: "M4 6h16M6 7l1 14h10l1-14M9 6V3h6v3m-5 4v7m4-7v7",
};
export const $ = (id) => document.getElementById(id);
export const node = (type, cls, text) => {
  const e = document.createElement(type);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
export function icon(key) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", "icon");
  svg.setAttribute("viewBox", "0 0 24 24");
  const path = document.createElementNS(svg.namespaceURI, "path");
  path.setAttribute("d", paths[key]);
  svg.append(path);
  return svg;
}
export function button(text, click, cls = "", ico = "") {
  const el = node("button", cls);
  el.type = "button";
  el.onclick = click;
  if (ico) el.append(icon(ico));
  if (cls.includes("square")) {
    el.setAttribute("aria-label", text);
    el.title = text;
  } else el.append(text);
  return el;
}
export function localize(zh) {
  document.documentElement.lang = zh ? "zh-CN" : "en";
  const local = (s) => s.split("|")[zh ? 1 : 0];
  for (const el of document.querySelectorAll("[data-copy],[data-label]")) {
    el.replaceChildren();
    if (el.dataset.icon) el.append(icon(el.dataset.icon));
    if (el.dataset.copy) el.append(local(el.dataset.copy));
    if (el.dataset.label) {
      el.title = local(el.dataset.label);
      el.setAttribute("aria-label", el.title);
    }
  }
  $("language").textContent = zh ? "EN" : "中文";
}
export function download(content, name, type) {
  const a = node("a");
  a.href = URL.createObjectURL(new Blob([content], { type: type + ";charset=utf-8" }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
let timer;
export function toast(text) {
  clearTimeout(timer);
  $("toast").textContent = text;
  $("toast").hidden = false;
  timer = setTimeout(() => ($("toast").hidden = true), 3500);
}
export function field(label, value = "", rows = 0, options = {}) {
  const wrap = node("label", "field");
  wrap.append(node("span", "label", label));
  const input = node(rows ? "textarea" : "input");
  if (rows) input.rows = rows;
  input.value = value;
  Object.assign(input, options);
  wrap.append(input);
  return { wrap, input };
}
export function feedback(error) {
  $("error").textContent = error.message || String(error);
}
export function dialog(title, content, controls, submit = null) {
  $("dialog-title").textContent = title;
  $("error").textContent = "";
  $("fields").replaceChildren(...content);
  $("controls").replaceChildren(...controls);
  $("form").onsubmit = (e) => {
    e.preventDefault();
    try {
      submit?.();
    } catch (err) {
      feedback(err);
    }
  };
  $("close").onclick = () => $("dialog").close();
  if (!$("dialog").open) $("dialog").showModal();
  $("fields").scrollTop = 0;
  $("fields").querySelector("input:not([type=file]),textarea")?.focus();
}
export function confirmButton(text) {
  const btn = node("button", "main", text);
  btn.type = "submit";
  return btn;
}
export function fileButton(text, accept, handler, multiple = false) {
  return button(
    text,
    () => {
      const picker = node("input");
      picker.type = "file";
      picker.multiple = multiple;
      picker.accept = accept;
      picker.onchange = async () => {
        try {
          const files = Array.from(picker.files);
          if (files.length > 24 || files.reduce((s, f) => s + f.size, 0) > 8000000)
            throw new Error("Use up to 24 files totaling at most 8 MB.");
          const decoder = new TextDecoder("utf-8", { fatal: true });
          const items = await Promise.all(
            files.map(async (f) => ({ name: f.name, text: decoder.decode(await f.arrayBuffer()) })),
          );
          if (items.length) await handler(items);
        } catch (err) {
          feedback(err);
        }
      };
      picker.click();
    },
    "",
    "folder",
  );
}
