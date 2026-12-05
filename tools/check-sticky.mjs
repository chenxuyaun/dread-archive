/**
 * check-sticky.mjs —— 验证桌面端预览吸顶。
 *
 * 用户两次指出左右两栏不协调。把热门推荐挪进左栏后，左栏比右栏高，
 * 往下滚时右侧会漏出空白。预览改成 sticky 后，滚动过程中它应始终贴在顶部。
 *
 * 用法：node tools/check-sticky.mjs [url]
 */

import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const url = process.argv[2] || 'https://horror.yuncai.site/';
const DEBUG_PORT = 9922;

const candidates = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  `${process.env.LOCALAPPDATA}/Google/Chrome/Application/chrome.exe`,
];
const chromePath = candidates.find((p) => p && existsSync(p));
if (!chromePath) {
  console.error('找不到 Chrome');
  process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const profile = mkdtempSync(join(tmpdir(), 'sticky-'));
const chrome = spawn(
  chromePath,
  ['--headless=new', '--disable-gpu', '--no-first-run', `--remote-debugging-port=${DEBUG_PORT}`, `--user-data-dir=${profile}`, 'about:blank'],
  { stdio: 'ignore' }
);

async function target() {
  for (let i = 0; i < 120; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch {
      /* 等待 */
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
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    const { resolve, reject } = pending.get(m.id);
    pending.delete(m.id);
    if (m.error) reject(new Error(JSON.stringify(m.error)));
    else resolve(m.result);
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
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url });
await sleep(3500);

const before = await evaluate(`document.querySelector("#case-preview")?.getBoundingClientRect().top`);
await evaluate(`window.scrollTo(0, 500)`);
await sleep(500);
const at500 = await evaluate(`document.querySelector("#case-preview")?.getBoundingClientRect().top`);
await evaluate(`window.scrollTo(0, 800)`);
await sleep(500);
const at800 = await evaluate(`document.querySelector("#case-preview")?.getBoundingClientRect().top`);
const stickied = await evaluate(`getComputedStyle(document.querySelector("#case-preview")).position`);

console.log(`未滚动时 top: ${Math.round(before)}`);
console.log(`滚 500px 后 top: ${Math.round(at500)}`);
console.log(`再滚到 800px 后 top: ${Math.round(at800)}`);
console.log(`position: ${stickied}`);

// 吸顶的判据是"滚起来以后贴在顶部不动"，而不是"位置没变"
const stuckNearTop = Math.abs(at500 - 18) <= 6 && Math.abs(at800 - 18) <= 6;
const movedUp = at500 < before - 50;
const ok = stickied === 'sticky' && stuckNearTop && movedUp;
console.log(ok ? '\n✅ 预览贴顶跟随，右侧不露空白' : '\n❌ 预览没有吸顶');

ws.close();
chrome.kill();
await sleep(300);
try {
  rmSync(profile, { recursive: true, force: true });
} catch {
  /* ignore */
}
process.exitCode = ok ? 0 : 1;
