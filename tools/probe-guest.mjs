/**
 * probe-guest.mjs —— 在线上用"完全没登录"的干净浏览器跑一遍：
 * 生成副本 → 自动保存 → 自动配图 → 图片上屏。
 *
 * 这是用户报告的场景："成功是成功了，但图片没生成出来"。
 * 用它确认游客路径真的能用，并且左侧构造控制台与右列高度齐平。
 *
 * 用法：node tools/probe-guest.mjs [--shot 输出.png]
 */

import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const argv = process.argv.slice(2);
const shotIndex = argv.indexOf('--shot');
const shotPath = shotIndex >= 0 ? argv[shotIndex + 1] : join(tmpdir(), 'probe-guest.png');

const url = 'https://horror.yuncai.site/';
const DEBUG_PORT = 9888;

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
const profile = mkdtempSync(join(tmpdir(), 'probe-guest-'));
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
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1100, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url });
await sleep(3000);

const guestState = await evaluate(`(() => ({
  profile: document.querySelector("#profile-name")?.textContent,
  artOn: document.querySelector("#art-block")?.dataset.arts,
}))()`);
console.log(`初始状态：${JSON.stringify(guestState)}`);

console.log('== 点击生成（未登录）==');
await evaluate(`document.querySelector("#generate-button").click()`);

// 等生成完成
for (let i = 0; i < 200; i++) {
  const state = await evaluate(`document.querySelector("#generate-status")?.dataset.state`);
  if (['success', 'error', 'timeout', 'malformed'].includes(state)) {
    console.log(`   生成状态：${state}`);
    break;
  }
  await sleep(1500);
}

// 等场景图
console.log('== 等场景配图 ==');
let artState = null;
for (let i = 0; i < 120; i++) {
  artState = await evaluate(`(() => {
    const img = document.querySelector('[data-art-target="scene"] img');
    return {
      ready: Boolean(img && !img.hidden && img.naturalWidth > 0),
      src: img ? img.getAttribute("src") : null,
      progress: document.querySelector("#art-progress")?.textContent || "",
      title: document.querySelector("#case-title")?.textContent,
    };
  })()`);
  if (artState.ready) break;
  await sleep(2000);
}
console.log(`   配图：${JSON.stringify(artState)}`);

// 图片解码完成 ≠ 已经画到屏幕上，等两拍再截，避免抢到黑帧
if (artState?.ready) {
  await sleep(2500);
  const artStyle = await evaluate(`(() => {
    const img = document.querySelector('[data-art-target="scene"] img');
    if (!img) return null;
    const cs = getComputedStyle(img);
    const rect = img.getBoundingClientRect();
    return {
      opacity: cs.opacity,
      display: cs.display,
      visibility: cs.visibility,
      w: Math.round(rect.width),
      h: Math.round(rect.height),
      naturalW: img.naturalWidth,
      naturalH: img.naturalHeight,
      complete: img.complete,
      zIndex: cs.zIndex,
    };
  })()`);
  console.log(`   场景图样式：${JSON.stringify(artStyle)}`);
}

// 两列高度是否齐平（用户指出的空隙）
const layout = await evaluate(`(() => {
  const left = document.querySelector(".builder-column");
  const right = document.querySelector("#case-preview");
  const consoleBox = document.querySelector("#build-console");
  return {
    leftHeight: left ? Math.round(left.getBoundingClientRect().height) : 0,
    rightHeight: right ? Math.round(right.getBoundingClientRect().height) : 0,
    consoleHeight: consoleBox ? Math.round(consoleBox.getBoundingClientRect().height) : 0,
    gap: left && right ? Math.round(Math.abs(left.getBoundingClientRect().height - right.getBoundingClientRect().height)) : -1,
  };
})()`);
console.log(`   两列高度：${JSON.stringify(layout)}`);

const shot = await send('Page.captureScreenshot', { format: 'png' });
writeFileSync(shotPath, Buffer.from(shot.data, 'base64'));
console.log(`截图: ${shotPath}`);

ws.close();
chrome.kill();
await sleep(300);
try {
  rmSync(profile, { recursive: true, force: true });
} catch {
  /* ignore */
}
