/**
 * measure-console.mjs —— 量构造控制台的最终高度，防止再被日志内容撑爆。
 *
 * 背景：为了让左列充盈，曾把 console-body 的 max-height 去掉，
 * 结果思考日志把整列撑到 8300px，右列跟着 stretch，整页变形。
 *
 * 用法：node tools/measure-console.mjs <url>
 */

import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const url = process.argv[2] || 'http://127.0.0.1:18760/';
const DEBUG_PORT = 9991;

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
const profile = mkdtempSync(join(tmpdir(), 'measure-console-'));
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
await sleep(2500);

// 模拟一次生成失败：直接注入大量日志，看布局会不会被撑爆
await evaluate(`(() => {
  const box = document.querySelector("#build-console");
  if (!box) return false;
  box.hidden = false;
  const body = document.querySelector("#console-body");
  for (let i = 0; i < 400; i++) {
    const line = document.createElement("div");
    line.className = "console-line is-info";
    line.innerHTML = '<span class="console-t">[12.3s]</span><span class="console-m">' +
      "模型正在逐字推演这一段很长的思考内容，用来测试极端情况下布局会不会被撑破。".repeat(3) + "</span>";
    body.appendChild(line);
  }
  return true;
})()`);
await sleep(600);

const metrics = await evaluate(`(() => {
  const rect = (sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { top: Math.round(r.top), height: Math.round(r.height), display: getComputedStyle(el).display };
  };
  const left = document.querySelector(".builder-column");
  const right = document.querySelector("#case-preview");
  const grid = document.querySelector(".workspace-grid");
  const detail = (el) => {
    if (!el) return null;
    const cs = getComputedStyle(el);
    return {
      row: cs.gridRowStart + " / " + cs.gridRowEnd,
      col: cs.gridColumnStart + " / " + cs.gridColumnEnd,
      alignSelf: cs.alignSelf,
      marginTop: cs.marginTop,
      marginBottom: cs.marginBottom,
      position: cs.position,
      top: cs.top,
      transform: cs.transform === "none" ? null : cs.transform,
    };
  };
  return {
    docScrollHeight: document.documentElement.scrollHeight,
    grid: grid
      ? {
          cols: getComputedStyle(grid).gridTemplateColumns,
          rows: getComputedStyle(grid).gridTemplateRows,
          align: getComputedStyle(grid).alignItems,
          gap: getComputedStyle(grid).gap,
        }
      : null,
    leftBox: (() => {
      const r = left?.getBoundingClientRect();
      return r ? { top: Math.round(r.top + window.scrollY), h: Math.round(r.height) } : null;
    })(),
    rightBox: (() => {
      const r = right?.getBoundingClientRect();
      return r ? { top: Math.round(r.top + window.scrollY), h: Math.round(r.height) } : null;
    })(),
    leftStyle: detail(left),
    rightStyle: detail(right),
    gridBox: (() => {
      const r = grid?.getBoundingClientRect();
      return r ? { top: Math.round(r.top + window.scrollY) } : null;
    })(),
    topGap: (left?.getBoundingClientRect().top ?? 0) - (right?.getBoundingClientRect().top ?? 0),
    consoleHeight: document.querySelector("#build-console")?.getBoundingClientRect().height ?? -1,
    previewHeight: right?.getBoundingClientRect().height ?? -1,
  };
})()`);

console.log(JSON.stringify(metrics, null, 2));

const ok =
  Math.abs(metrics.topGap) <= 2 &&
  metrics.consoleHeight <= 600 &&
  metrics.previewHeight < 4000 &&
  metrics.docScrollHeight < 6000;
console.log(ok ? '\n✅ 顶部对齐、控制台有上限' : '\n❌ 布局异常（顶部未对齐或控制台/右列被撑爆）');

ws.close();
chrome.kill();
await sleep(300);
try {
  rmSync(profile, { recursive: true, force: true });
} catch {
  /* ignore */
}
process.exitCode = ok ? 0 : 1;
