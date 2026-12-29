# Citewake · 引文核对工作台

**模型一字不差地引用了时刻表，可那是昨天的版本。**

[**打开中文演示 →**](https://cybom.github.io/citewake/#zh) · [English](README.md) · [下载离线版](https://github.com/cybom/citewake/raw/refs/heads/main/docs/index.html) · [数据格式与核对规则](docs/protocol.md) · [MIT](LICENSE)

把大模型回答拆成「结论、来源、引文」，逐条回到原文核对。换一版资料后，可以直接看到哪些引文失效、哪些数字变了。网页是一个独立 HTML 文件，命令行还可以检索资料、调用本地模型并核对回答。

[![渡轮班次从每 20 分钟一班改为每 30 分钟一班，工作台逐字标出改动。](docs/workspace.png)](https://cybom.github.io/citewake/#zh)

## 用一分钟找出四处问题

打开虚构案例 [回家的最后一班渡轮](https://cybom.github.io/citewake/#zh)。六条结论中有四条需要复核。

1. 首条引文只在旧版时刻表中出现。新版已改为 **30 分钟**，采用新引文后还要同步改结论。只换引文仍会提示数字不一致。
2. 票价写成了 **18 元**，引用的原文却是 **12 元**。电动滑板车一条又把“不可携带”写成了“可以携带”。
3. 折叠自行车这条找对了句子，却标错了资料编号。确认 S2 中的原文后，可以直接采用段落。
4. 导出可编辑笔记本，或把复核报告保存为 Markdown、JSON。编辑记录只保留在当前标签页，关页前请先导出。

“已定位”代表在指定资料中找到唯一匹配，且当前规则没有警告。它不能证明结论成立。比如“周五阅览室 19:00 关门”被概括成“阅览室 19:00 关门”，时间虽对，适用条件却丢了。仍需人工核对上下文和来源可信度。

## 换成自己的资料

新建核对，粘贴原文或选择 UTF-8 的 TXT、Markdown 文件。在回答框中每行填写一条结论，使用空格分隔符 ` :: ` 连接连续引文。

```text
[S1] 阅览室周五 19:00 关门。 :: 阅览室周五 19:00 关门，周末 17:00 关门。
```

也可以用工作台里的提示词功能，检索相关段落，自行选择是否交给模型，然后粘贴模型返回的 JSON。到资料栏选择“更新版本”，可以保留上一版，再次检查全部引文。

## 接入本地流程

使用 Node.js 20 或更新版本，运行命令行无需安装依赖。

```sh
git clone https://github.com/cybom/citewake.git
cd citewake
node bin/citewake.mjs audit examples/ferry.zh-CN.json --zh --markdown
node bin/citewake.mjs audit examples/ferry.zh-CN.json --strict
```

第二条核对命令会按预期返回 **1**。严格模式下，有待核对项或没有结论都返回 1，参数或数据出错返回 **2**。用自己的文件时，请保持顺序一致，编号按 `S1`、`S2` 依次生成。命令拒绝覆盖已有输出。

```sh
node bin/citewake.mjs prepare guide.md fares.txt -q "成人票多少钱？" -o prompt.txt
node bin/citewake.mjs import guide.md fares.txt --answer answer.txt -o check.json
node bin/citewake.mjs audit check.json --zh --markdown -o review.md
```

### 调用本地模型

已运行 [Ollama 兼容接口](https://docs.ollama.com/api/openai-compatibility) 时，换成已安装的模型名即可。也可以将 `--base` 指向其他兼容 Chat Completions 的本地服务。

```sh
node bin/citewake.mjs ask examples/ferry.zh-CN.json --model qwen2.5:0.5b -q "北码头的末班船几点出发？" -o reply.json
node bin/citewake.mjs audit reply.json --zh --markdown
```

默认地址为 `http://127.0.0.1:11434/v1`。输出格式可选 `--structured json`（默认）、`schema`（支持严格结构化输出的服务）或 `off`（仅靠提示词约束，模型仍需返回结构化文本）。开发时用 llama.cpp 加载 Qwen2.5-0.5B-Instruct，做过中英文问答验证。小模型有时把问题复述一遍就算回答，工具会提示复核这类结论。

### 从 PDF 导入

仅处理可信且带文字层的 PDF。建议在 Python 3.10+ 虚拟环境中运行。只有一版资料时去掉 `--previous older.pdf`，将生成的 JSON 在网页里打开或交给命令行。

```sh
python -m pip install "pypdf>=6,<7"
python tools/pdf_sources.py schedule.pdf --previous older.pdf -o schedule.json
```

页码按 PDF 的物理页序计算，可能与印刷页码不同。表格、分栏、公式需要人工检查。纯扫描件请先做 OCR 并核对结果。

## 隐私与开发

- 网页在标签页内处理资料，禁止应用发起网络请求。敏感文档建议下载离线版。笔记本含全文，报告含原文片段，分享前请检查。
- 只有命令行 `ask` 会请求模型，发送问题、选中的当前版段落及位置和提示词。远程调用须指定 HTTPS 地址并主动传入 `--allow-remote`。仅为信任的服务设置 `CITEWAKE_API_KEY`。资料中也可能夹带误导模型的指令。
- 运行 `npm ci --ignore-scripts` 安装开发工具，再执行 `npm test`、`npm run build`、`npm run test:browser`。必要时将 `BROWSER_PATH` 指向 Chrome 或 Edge。界面变更需同时提交重新生成的 `docs/index.html`。

选题参考了 [RAGFlow](https://github.com/infiniflow/ragflow) 和 [Dify](https://github.com/langgenius/dify) 等项目中的检索与引用场景。全部示例为虚构资料。采用 [MIT 许可证](LICENSE)。
