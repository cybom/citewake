import { build } from "esbuild";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
process.chdir(root);
const [shell, style, bundle] = await Promise.all([
  readFile("web/index.html", "utf8"),
  readFile("web/style.css", "utf8"),
  build({
    entryPoints: ["web/app.js"],
    bundle: true,
    format: "iife",
    platform: "browser",
    target: ["es2022"],
    charset: "utf8",
    legalComments: "none",
    write: false,
  }),
]);
const script = bundle.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
const html = shell.replace("/*STYLE*/", () => style).replace("/*SCRIPT*/", () => script);
await mkdir("docs", { recursive: true });
await writeFile("docs/index.html", html);
console.log("Built a portable docs/index.html");
