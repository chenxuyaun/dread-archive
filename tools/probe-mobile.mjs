/**
 * probe-mobile.mjs —— 用 CDP 在真实浏览器里量指定 URL 的手机布局，可选截图。
 *
 * 存在的原因：headless 的 --window-size 截图宽度不等于布局宽度，
 * 光看截图会误判有没有横向溢出。这里用 Emulation 覆盖设备尺寸，再读
 * scrollWidth / innerWidth，并且能顺手存一张真实尺寸的截图。
 *
 * 用法：
 *   node tools/probe-mobile.mjs [url] [width] [--shot <png path>]
 */

import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const argv = process.argv.slice(2);
const shotIndex = argv.indexOf('--shot');
const shotPath = shotIndex >= 0 ? argv[shotIndex + 1] : '';
const fullPage = argv.includes('--full');
const scrollIndex = argv.indexOf('--scroll');
const scrollTo = scrollIndex >= 0 ? Number(argv[scrollIndex + 1] || 0) : 0;

// 位置参数要跳过带值的开关；索引为 -1 时不能误伤第 0 个参数
const positional = argv.filter((a, i) => {
  if (a.startsWith('--')) return false;
  if (shotIndex >= 0 && i === shotIndex + 1) return false;
  if (scrollIndex >= 0 && i === scrollIndex + 1) return false;
  return true;
});

const url = positional[0] || 'https://horror.yuncai.site/';
const width = Number(positional[1] || 390);
const DEBUG_PORT = 9333;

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

const profile = mkdtempSync(join(tmpdir(), 'probe-'));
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

async function waitTarget() {
  for (let i = 0; i < 100; i++) {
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

const wsUrl = await waitTarget();
const ws = new WebSocket(wsUrl);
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

async function evaluate(expression) {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  return r.result?.value;
}

await send('Runtime.enable');
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 2, mobile: true });

await send('Page.navigate', { url });
await sleep(3500);

if (scrollTo > 0) {
  await evaluate(`window.scrollTo(0, ${scrollTo})`);
  await sleep(1200);
}

// 顺便报一下图片的真实加载状态：光看截图分不清"没加载"和"加载了但被盖住"
const imageState = await evaluate(`(() => {
  const imgs = Array.from(document.images);
  return {
    total: imgs.length,
    complete: imgs.filter((i) => i.complete && i.naturalWidth > 0).length,
    broken: imgs.filter((i) => i.complete && i.naturalWidth === 0).map((i) => i.currentSrc || i.src),
    pending: imgs.filter((i) => !i.complete).length,
  };
})()`);

const report = await evaluate(`(() => {
  const de = document.documentElement;
  const offenders = [];
  // 找出真正溢出视口的元素，光看 scrollWidth 不知道是谁撑破的
  for (const el of document.querySelectorAll("*")) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) continue;
    if (r.right > window.innerWidth + 1) {
      offenders.push({
        tag: el.tagName.toLowerCase(),
        cls: String(el.className || "").slice(0, 40),
        right: Math.round(r.right),
        width: Math.round(r.width),
      });
    }
  }
  return {
    innerWidth: window.innerWidth,
    scrollWidth: de.scrollWidth,
    overflow: de.scrollWidth - window.innerWidth,
    topLevel: offenders.slice(0, 12),
    count: offenders.length,
  };
})()`);

console.log(`URL: ${url}`);
console.log(`目标宽度: ${width}`);
console.log(JSON.stringify({ ...report, images: imageState }, null, 2));

if (shotPath) {
  const shot = await send('Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: fullPage,
    ...(fullPage ? { clip: { x: 0, y: 0, width, height: await evaluate('document.documentElement.scrollHeight'), scale: 1 } } : {}),
  });
  writeFileSync(shotPath, Buffer.from(shot.data, 'base64'));
  console.log(`截图已保存: ${shotPath}${fullPage ? '（整页）' : ''}`);
}

ws.close();
chrome.kill();
await sleep(300);
try {
  rmSync(profile, { recursive: true, force: true });
} catch {
  /* ignore */
}
