/**
 * audit-contrast.mjs —— 用真实浏览器算 WCAG 对比度。
 *
 * 为什么要在浏览器里算：CSS 里颜色是分层继承的（有的写在变量里、有的写在
 * 局部规则里、还有 rgba 叠在渐变上），静态读文件根本算不准。只有让浏览器
 * 完成层叠，拿到最终计算值 + 实际背景，才靠谱。
 *
 * 用法：node tools/audit-contrast.mjs [url] [--viewport 1280x900]
 * 退出码：有 AA 不达标（正文 4.5、大字 3.0）时为 1
 */

import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const argv = process.argv.slice(2);
const URL_TARGET = argv.find((a) => !a.startsWith('--')) || 'http://127.0.0.1:18730/';
const vpArg = argv.includes('--viewport') ? argv[argv.indexOf('--viewport') + 1] : '1280x900';
const [W, H] = vpArg.split('x').map(Number);
const DEBUG_PORT = 9997;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const candidates = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  `${process.env.LOCALAPPDATA}/Google/Chrome/Application/chrome.exe`,
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
];
const chromePath = candidates.find((p) => p && existsSync(p));
if (!chromePath) {
  console.error('找不到 Chrome');
  process.exit(1);
}

const profile = mkdtempSync(join(tmpdir(), 'contrast-'));
const chrome = spawn(
  chromePath,
  ['--headless=new', '--disable-gpu', '--no-first-run', '--hide-scrollbars', `--remote-debugging-port=${DEBUG_PORT}`, `--user-data-dir=${profile}`, 'about:blank'],
  { stdio: 'ignore' }
);

async function targetUrl() {
  for (let i = 0; i < 150; i += 1) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch {
      /* 等 */
    }
    await sleep(200);
  }
  throw new Error('Chrome 未就绪');
}

const ws = new WebSocket(await targetUrl());
await new Promise((res, rej) => {
  ws.addEventListener('open', res, { once: true });
  ws.addEventListener('error', rej, { once: true });
});

let seq = 0;
const pending = new Map();
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    const { resolve: ok, reject } = pending.get(m.id);
    pending.delete(m.id);
    if (m.error) reject(new Error(JSON.stringify(m.error)));
    else ok(m.result);
  }
});
const send = (method, params = {}) =>
  new Promise((ok, reject) => {
    const id = ++seq;
    pending.set(id, { resolve: ok, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result?.value;
};

await send('Runtime.enable');
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });

/** 在页面里注入对比度算法并扫描 */
const SCAN = `(() => {
  const parse = (c) => {
    const m = String(c).match(/rgba?\\(([^)]+)\\)/);
    if (!m) return null;
    const parts = m[1].split(',').map((x) => parseFloat(x.trim()));
    return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 };
  };
  const lum = ({ r, g, b }) => {
    const f = (v) => {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const over = (fg, bg) => ({
    r: fg.r * fg.a + bg.r * (1 - fg.a),
    g: fg.g * fg.a + bg.g * (1 - fg.a),
    b: fg.b * fg.a + bg.b * (1 - fg.a),
    a: 1,
  });
  const ratio = (a, b) => {
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  };
  /** 往上找第一个不透明的实际背景 */
  const bgOf = (el) => {
    let node = el;
    let acc = null;
    while (node && node !== document.documentElement) {
      const s = getComputedStyle(node);
      const c = parse(s.backgroundColor);
      if (c && c.a > 0) {
        acc = acc ? over(acc, c) : c;
        if (c.a >= 0.99) return acc;
      }
      if (s.backgroundImage && s.backgroundImage !== 'none' && s.backgroundImage.includes('gradient')) {
        // 渐变没法精确取色，用根背景当兜底
        break;
      }
      node = node.parentElement;
    }
    const root = parse(getComputedStyle(document.body).backgroundColor) || { r: 12, g: 11, b: 14, a: 1 };
    return acc ? over(acc, root.a >= 0.99 ? root : { r: 12, g: 11, b: 14, a: 1 }) : root;
  };

  const out = [];
  const seen = new Set();
  document.querySelectorAll('body *').forEach((el) => {
    if (el.closest('[hidden]')) return;
    const rect = el.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return;
    const s = getComputedStyle(el);
    if (s.visibility === 'hidden' || s.display === 'none' || parseFloat(s.opacity) === 0) return;

    // 只统计直接含文本的元素
    const hasText = Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim().length > 0);
    if (!hasText) return;
    // 图标用 currentColor 绘制的 svg 不算文本
    if (el.tagName === 'svg' || el.tagName === 'PATH') return;

    const fg = parse(s.color);
    if (!fg) return;
    const bg = bgOf(el);
    const composed = over(fg, bg);
    const r = ratio(composed, bg);

    const size = parseFloat(s.fontSize);
    const bold = parseInt(s.fontWeight, 10) >= 700;
    const large = size >= 24 || (bold && size >= 18.66);
    const need = large ? 3 : 4.5;

    const key = s.color + '|' + s.fontSize + '|' + el.className;
    if (seen.has(key)) return;
    seen.add(key);

    if (r < need) {
      out.push({
        text: (el.textContent || '').trim().slice(0, 34),
        color: s.color,
        bg: 'rgb(' + Math.round(bg.r) + ',' + Math.round(bg.g) + ',' + Math.round(bg.b) + ')',
        size,
        bold,
        ratio: Math.round(r * 100) / 100,
        need,
        cls: String(el.className || '').slice(0, 40),
        tag: el.tagName.toLowerCase(),
      });
    }
  });
  return out;
})()`;

const pages = [
  { name: '工作台', hash: '#workbench' },
  { name: '我的副本', hash: '#cases' },
  { name: '副本图鉴', hash: '#rules' },
  { name: '规则设定', hash: '#guide' },
  { name: '战绩册', hash: '#playbook' },
];

const all = [];
for (const page of pages) {
  await send('Page.navigate', { url: URL_TARGET.replace(/[#?].*$/, '') + page.hash });
  await sleep(2200);
  // 关掉首次引导，否则遮挡
  await evaluate(`document.querySelector('[data-welcome="start"]')?.click()`).catch(() => {});
  await sleep(300);
  const found = await evaluate(SCAN);
  for (const item of found) all.push({ page: page.name, ...item });
  console.log(`  ${page.name}: ${found.length} 处不达标`);
}

// 去重（同一个颜色组合在多页出现只报一次）
const seen = new Set();
const uniq = [];
for (const item of all) {
  const key = `${item.color}|${item.bg}|${item.size}|${item.need}`;
  if (seen.has(key)) continue;
  seen.add(key);
  uniq.push(item);
}

console.log('\n=== 对比度不达标清单（WCAG AA）===');
if (!uniq.length) {
  console.log('全部达标。');
} else {
  for (const item of uniq.sort((a, b) => a.ratio - b.ratio)) {
    console.log(
      `${String(item.ratio).padStart(5)} < ${item.need}  ${item.page}  <${item.tag}>  ${item.size}px${item.bold ? ' bold' : ''}\n` +
        `        文字: "${item.text}"\n` +
        `        前景 ${item.color}  背景 ${item.bg}  class=${item.cls}`
    );
  }
}

ws.close();
chrome.kill();
await sleep(300);
try {
  rmSync(profile, { recursive: true, force: true });
} catch {
  /* ignore */
}

console.log(`\n合计 ${uniq.length} 处需要修。`);
process.exitCode = uniq.length ? 1 : 0;

