import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const run = (...args) =>
  spawnSync(process.execPath, ["bin/citewake.mjs", ...args], { encoding: "utf8", timeout: 10000 });
test("demo fixtures stay identical to the CLI", () => {
  for (const [file, flag] of [
    ["ferry.json", []],
    ["ferry.zh-CN.json", ["--zh"]],
  ]) {
    assert.deepEqual(
      JSON.parse(run("demo", ...flag).stdout),
      JSON.parse(readFileSync("examples/" + file, "utf8")),
    );
  }
});
test("strict mode distinguishes review from invalid input", () => {
  assert.equal(run("audit", "examples/ferry.json", "--strict").status, 1);
  assert.equal(run("audit", "examples/ferry.json").status, 0);
  assert.equal(run("audit", "missing.json").status, 2);
  assert.match(run("audit", "examples/ferry.zh-CN.json", "--zh", "--markdown").stdout, /4 条待复核/);
});
test("import and prepare support UTF-8 paths and preserve existing output", (t) => {
  const root = mkdtempSync(join(tmpdir(), "citewake-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const src = join(root, "码头.md"),
    response = join(root, "answer.txt"),
    out = join(root, "note.json");
  writeFileSync(src, "The ferry leaves at nine.");
  writeFileSync(response, "[S1] The ferry leaves at nine. :: The ferry leaves at nine.");
  const result = run("import", src, "--answer", response, "-o", out);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(run("audit", out, "--strict").status, 0);
  assert.equal(run("demo", "-o", out).status, 2);
  assert.match(run("prepare", out, "-q", "ferry").stdout, /leaves at nine/);
});
test("remote calls fail closed before a request", () => {
  const p = run("ask", "examples/ferry.json", "--model", "demo", "--base", "https://example.invalid/v1");
  assert.equal(p.status, 2);
  assert.match(p.stderr, /allow-remote/);
});
