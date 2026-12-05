/**
 * peek.mjs —— 用无头 Chrome 打开一个页面并打印可见文本。
 *
 * 用途：命令行被 Cloudflare 挡住时（返回 "Just a moment..."），
 * 用真实浏览器渲染一次，看页面到底要求什么。
 *
 * 用法：node tools/peek.mjs <url> [等待秒数]
 */

import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const url = process.argv[2];
const waitSeconds = Number(process.argv[3] || 8);
const clickIndex = process.argv.indexOf('--click');
const clickSelector = clickIndex >= 0 ? process.argv[clickIndex + 1] : '';
const shotIndex = process.argv.indexOf('--shot');
const shotPath = shotIndex >= 0 ? process.argv[shotIndex + 1] : '';
if (!url) {
  console.error('用法：node tools/peek.mjs <url> [等待秒数] [--click 选择器] [--shot 输出.png]');
  process.exit(1);
}

const DEBUG_PORT = 9911;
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
const profile = mkdtempSync(join(tmpdir(), 'peek-'));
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
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url });
await sleep(waitSeconds * 1000);

if (clickSelector) {
  await evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(clickSelector)});
    if (el) el.click();
    return Boolean(el);
  })()`);
  await sleep(1500);
}

if (shotPath) {
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  const { writeFileSync } = await import('node:fs');
  writeFileSync(shotPath, Buffer.from(shot.data, 'base64'));
  console.log(`截图: ${shotPath}`);
}

const info = await evaluate(`(() => ({
  title: document.title,
  url: location.href,
  text: (document.body?.innerText || "").replace(/\\n{3,}/g, "\\n\\n").slice(0, 3000),
  links: Array.from(document.querySelectorAll("a")).map((a) => a.textContent.trim() + " -> " + a.href).filter((s) => s.length > 4).slice(0, 30),
}))()`);

console.log(`标题: ${info.title}`);
console.log(`地址: ${info.url}`);
console.log('--- 正文 ---');
console.log(info.text || '(空)');
console.log('--- 链接 ---');
console.log(info.links.join('\n') || '(无)');

ws.close();
chrome.kill();
await sleep(300);
try {
  rmSync(profile, { recursive: true, force: true });
} catch {
  /* ignore */
}
