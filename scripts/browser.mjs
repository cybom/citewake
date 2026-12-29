import { chromium } from "playwright-core";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";

const require = createRequire(import.meta.url);
const chromiumOptions = process.env.BROWSER_PATH
  ? { executablePath: process.env.BROWSER_PATH }
  : { channel: process.platform === "win32" ? "msedge" : "chrome" };
const browser = await chromium.launch({ ...chromiumOptions, headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 940 }, locale: "en-US" });
  page.setDefaultTimeout(6000);
  const errors = [],
    requests = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route(/^https?:\/\//, (r) => {
    requests.push(r.request().url());
    return r.abort();
  });
  const url = pathToFileURL(resolve("docs/index.html")).href;
  await page.goto(url);
  const shot = async (suffix) => {
    if (process.env.SCREENSHOT_DIR)
      await page.screenshot({
        path: resolve(process.env.SCREENSHOT_DIR, "citewake-" + suffix + ".png"),
        fullPage: true,
        animations: "disabled",
      });
  };
  const checkA11y = async () => {
    if (!(await page.evaluate(() => !!window.axe)))
      await page.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
    const failures = await page.evaluate(async () => {
      const { violations } = await window.axe.run(document, {
        runOnly: ["wcag2a", "wcag2aa", "wcag21aa"],
      });
      return violations.map((v) => [
        v.id,
        v.nodes.slice(0, 2).map((n) => [n.target, n.failureSummary.slice(0, 200)]),
      ]);
    });
    assert.deepEqual(failures, []);
  };
  const btn = (name) => page.getByRole("button", { name, exact: true });
  async function download(control) {
    const result = page.waitForEvent("download");
    await control.click();
    const file = await result;
    return { text: await readFile(await file.path(), "utf8"), name: file.suggestedFilename() };
  }
  await shot("desktop");
  await checkA11y();

  assert.equal(await page.locator(".item").count(), 6);
  assert.equal(await page.innerText(".before del"), "20");
  assert.equal(await page.innerText(".after ins"), "30");
  await btn("Review replacement").click();
  const claim = page.locator("#fields textarea").first();
  await claim.fill("Night ferries run every 30 minutes.");
  await btn("Save & check").click();
  assert.equal(await page.innerText(".claim-status .badge"), "Located");
  await page.click("#undo");
  assert.equal(await page.innerText(".claim-status .badge"), "Source changed");

  await page.click("#issues");
  assert.equal(await page.locator(".item").count(), 4);
  await page.click("#search-toggle");
  await page.fill("#search", "bicycles");
  assert.equal(await page.locator(".item").count(), 1);
  await btn("Use passage").click();
  assert.equal(await page.locator("dialog select").inputValue(), "S2");
  await btn("Save & check").click();
  assert.equal(await page.innerText(".claim-status .badge"), "Located");

  await page.click("#new");
  await page.locator("#fields input").first().fill("A <b>literal</b> title");
  await page.locator(".group textarea").fill("Evening trains leave at 21:30.");
  await page
    .locator("#fields textarea")
    .last()
    .fill("[S1] Evening trains leave at 21:30. :: Evening trains leave at 21:30.");
  await btn("Open notebook").click();
  assert.equal(await page.locator("h1 b").count(), 0);
  assert.ok((await page.innerText("#summary")).includes("0 to review"));
  await page.click("#sources-tab");
  await btn("New edition").click();
  await page.locator("#fields textarea").first().fill("Evening trains leave at 21:45.");
  await btn("Save & recheck").click();
  assert.equal(await page.innerText(".claim-status .badge"), "Source changed");
  await page.click("#export");
  const saved = await download(btn("Save editable notebook"));
  const data = JSON.parse(saved.text);
  assert.equal(data.sources[0].previous, "Evening trains leave at 21:30.");
  assert.equal(data.sources[0].text, "Evening trains leave at 21:45.");

  await page.click("#sample");
  await page.click("#open");
  const pick = page.waitForEvent("filechooser");
  await btn("Choose notebook JSON").click();
  await (
    await pick
  ).setFiles({ name: saved.name, mimeType: "application/json", buffer: Buffer.from(saved.text) });
  await page.locator("#dialog").waitFor({ state: "hidden" });
  assert.equal(await page.innerText("h1"), data.title);
  await page.click("#prompt");
  await page.locator("#fields textarea").first().fill("When do trains leave?");
  const prompt = await page.locator("#fields textarea").last().inputValue();
  assert.ok(prompt.includes("21:45") && !prompt.includes("21:30"));
  await btn("Paste response").click();
  await page
    .locator("#fields textarea")
    .fill(
      JSON.stringify({
        claims: [
          { source: "S1", claim: "Trains leave at 21:45.", quote: "Evening trains leave at 21:45." },
        ],
      }),
    );
  await page.check("#fields input[type=checkbox]");
  await btn("Check answer").click();
  assert.equal(await page.innerText(".claim-status .badge"), "Located");
  await page.click("#export");
  const report = await download(btn("Markdown report"));
  assert.match(report.text, /21:45/);
  assert.ok(!report.text.includes("<b>"));
  await page.goto(url + "#zh");
  await page.reload();
  assert.equal(await page.innerText("h1"), "回家的最后一班渡轮");
  await page.click("#guide");
  await page.keyboard.press("Escape");
  await checkA11y();

  for (const width of [1280, 1024, 810, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    const dimensions = await page.evaluate(() => [
      document.documentElement.scrollWidth,
      document.documentElement.clientWidth,
    ]);
    assert.ok(dimensions[0] <= dimensions[1], "Horizontal overflow at " + width + " px");
    if (width === 390 || width === 1024) await shot(width);
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(requests, []);
  console.log(
    "Browser workflows, offline operation, responsive widths and automated accessibility checks passed.",
  );
} finally {
  await browser.close();
}
