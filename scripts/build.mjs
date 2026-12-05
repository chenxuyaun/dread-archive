import { cpSync, copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(projectRoot, "dist");
rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

const html = readFileSync(path.join(projectRoot, "index.html"), "utf8")
  .replace('href="/src/styles.css"', 'href="/styles.css"')
  .replace('src="/src/app.js"', 'src="/app.js"');
writeFileSync(path.join(dist, "index.html"), html);
copyFileSync(path.join(projectRoot, "src/app.js"), path.join(dist, "app.js"));
// 试玩引擎是动态 import 的独立模块，必须一起发出去
copyFileSync(path.join(projectRoot, "src/play-engine.mjs"), path.join(dist, "play-engine.mjs"));
copyFileSync(path.join(projectRoot, "src/play-config.mjs"), path.join(dist, "play-config.mjs"));
copyFileSync(path.join(projectRoot, "src/styles.css"), path.join(dist, "styles.css"));
copyFileSync(path.join(projectRoot, "favicon.svg"), path.join(dist, "favicon.svg"));
cpSync(path.join(projectRoot, "assets"), path.join(dist, "assets"), { recursive: true });
console.log("Built static site into dist/");

