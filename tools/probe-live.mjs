/**
 * probe-live.mjs —— 在真实线上站点按手机尺寸点一次生成，验证整条用户路径。
 *
 * 它回答两个具体问题：
 *   1. 手机上点「开始生成」后，预览会不会自动滚进视口（否则用户以为没反应）
 *   2. 生成到底成不成，失败的话前端显示的具体原因是什么
 *
 * 用法：
 *   node tools/probe-live.mjs                      默认 https://horror.yuncai.site/ 390 宽
 *   node tools/probe-live.mjs <url> <width>
 *
 * 注意：会真的调用一次模型（耗时 1-5 分钟，计入每日额度）。
 */

import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const url = process.argv[2] || 'https://horror.yuncai.site/';
const width = Number(process.argv[3] || 390);
const DEBUG_PORT = 9444;

const candidates = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  `${process.env.LOCALAPPDATA}/Google/Chrome/Application/chrome.exe`,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
];
const chromePath = candidates.find((p) => p && existsSync(p));
if (!chromePath) {
  console.error('找不到 Chrome/Edge');
  process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const profile = mkdtempSync(join(tmpdir(), 'probe-live-'));
const chrome = spawn(
  chromePath,
  [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    `--remote-debugging-port=${DEBUG_PORT}`,
    `--user-data-dir=${profile}`,
    'about:blank',
  ],
  { stdio: 'ignore' }
);

async function target() {
  for (let i = 0; i < 120; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch {
      /* 还没起来 */
    }
    await sleep(200);
  }
  throw new Error('Chrome 未就绪');
}

const ws = new WebSocket(await target());
await new Promise((res, rej) => {
  ws.addEventListener('open', res, { once: true });
  ws.addEventListener('error', rej, { once: true });
});

let seq = 0;
const pending = new Map();
const pageErrors = [];
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    const { resolve, reject } = pending.get(m.id);
    pending.delete(m.id);
    if (m.error) reject(new Error(JSON.stringify(m.error)));
    else resolve(m.result);
    return;
  }
  if (m.method === 'Runtime.exceptionThrown') {
    pageErrors.push(m.params?.exceptionDetails?.exception?.description || 'exception');
  }
});
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result?.value;
};

await send('Runtime.enable');
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 2, mobile: true });
await send('Page.navigate', { url });
await sleep(3500);

console.log(`URL: ${url}  宽度: ${width}`);

const before = await evaluate(`(() => {
  const el = document.querySelector("#case-preview");
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { top: Math.round(r.top), inView: r.top < window.innerHeight && r.top >= 0 };
})()`);
console.log(`点击前预览面板: ${JSON.stringify(before)}`);

await evaluate(`document.querySelector("#generate-button").click()`);
await sleep(1500);

const during = await evaluate(`(() => {
  const el = document.querySelector("#case-preview");
  const r = el.getBoundingClientRect();
  return {
    top: Math.round(r.top),
    inView: r.top < window.innerHeight && r.top >= -2,
    state: document.querySelector("#generate-status")?.dataset.state,
    text: document.querySelector("#generate-status .status-text")?.textContent || "",
  };
})()`);
console.log(`生成中: ${JSON.stringify(during)}`);

// 最多等 6 分钟（推理模型慢）
let final = null;
for (let i = 0; i < 240; i++) {
  final = await evaluate(`(() => {
    const bar = document.querySelector("#generate-status");
    if (!bar) return null;
    return {
      state: bar.dataset.state,
      text: bar.querySelector(".status-text")?.textContent || "",
      title: document.querySelector("#case-title")?.textContent || "",
      draft: document.querySelector("#draft-label")?.textContent || "",
    };
  })()`);
  if (final && ['success', 'error', 'timeout', 'demo', 'malformed'].includes(final.state)) break;
  await sleep(1500);
}

console.log(`最终: ${JSON.stringify(final, null, 2)}`);

const shot = await send('Page.captureScreenshot', { format: 'png' });
const shotPath = join(tmpdir(), `probe-live-${Date.now()}.png`);
writeFileSync(shotPath, Buffer.from(shot.data, 'base64'));
console.log(`截图: ${shotPath}`);

if (pageErrors.length) console.log(`页面异常: ${pageErrors.slice(0, 3).join(' | ')}`);

ws.close();
chrome.kill();
await sleep(300);
try {
  rmSync(profile, { recursive: true, force: true });
} catch {
  /* ignore */
}

process.exitCode = final?.state === 'success' ? 0 : 1;
