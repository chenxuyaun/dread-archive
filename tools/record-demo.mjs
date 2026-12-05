/**
 * record-demo.mjs —— 自动录一段站点演示视频。
 *
 * 原理：用 CDP 的 Page.startScreencast 抓帧（每帧带时间戳），
 * 按真实间隔写成 ffmpeg 的 concat 清单，再合成 mp4。这样操作节奏就是真实节奏。
 *
 * 用法：
 *   node tools/record-demo.mjs                 # 录线上站点，默认 1280 宽
 *   node tools/record-demo.mjs --url http://127.0.0.1:18730 --out demo.mp4
 *   node tools/record-demo.mjs --width 1600 --scale 1.5
 *
 * 产物：默认 docs/video/demo.mp4
 */

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const APP = resolve(HERE, '..');

const argv = process.argv.slice(2);
const argOf = (name, dflt) => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : dflt;
};

const URL_TARGET = argOf('--url', 'https://horror.yuncai.site/');
const OUT = resolve(argOf('--out', join(APP, 'docs', 'video', 'demo.mp4')));
const WIDTH = Number(argOf('--width', 1280));
const HEIGHT = Number(argOf('--height', 800));
const DEBUG_PORT = 9966;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const chromeCandidates = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  `${process.env.LOCALAPPDATA}/Google/Chrome/Application/chrome.exe`,
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
];
const chromePath = chromeCandidates.find((p) => p && existsSync(p));
if (!chromePath) {
  console.error('找不到 Chrome');
  process.exit(1);
}

mkdirSync(dirname(OUT), { recursive: true });
const work = mkdtempSync(join(tmpdir(), 'dread-rec-'));
const profile = mkdtempSync(join(tmpdir(), 'dread-rec-prof-'));

const chrome = spawn(
  chromePath,
  [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--no-first-run',
    `--window-size=${WIDTH},${HEIGHT}`,
    `--remote-debugging-port=${DEBUG_PORT}`,
    `--user-data-dir=${profile}`,
    'about:blank',
  ],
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
const frames = [];

ws.addEventListener('message', (e) => {
  const msg = JSON.parse(e.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve: ok, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(JSON.stringify(msg.error)));
    else ok(msg.result);
    return;
  }
  if (msg.method === 'Page.screencastFrame') {
    frames.push({ data: msg.params.data, ts: msg.params.metadata.timestamp });
    send('Page.screencastFrameAck', { sessionId: msg.params.sessionId }).catch(() => {});
  }
});

function send(method, params = {}) {
  return new Promise((ok, reject) => {
    const id = ++seq;
    pending.set(id, { resolve: ok, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function evaluate(expression) {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result?.value;
}

async function click(selector, waitMs = 900) {
  const ok = await evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return false;
    el.scrollIntoView({ block: 'center' });
    el.click();
    return true;
  })()`);
  if (!ok) console.log(`  ! 找不到 ${selector}`);
  await sleep(waitMs);
}

await send('Runtime.enable');
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 2, mobile: false });
await send('Page.startScreencast', { format: 'jpeg', quality: 85, maxWidth: WIDTH, maxHeight: HEIGHT });

console.log(`== 录制 ${URL_TARGET} @ ${WIDTH}x${HEIGHT} ==`);
await send('Page.navigate', { url: URL_TARGET });
await sleep(3500);

/* ── 演示脚本 ───────────────────────────────────────────── */

// 1. 工作台总览
await sleep(1200);

// 2. 进试玩
await click('[data-action="play"]', 1600);
console.log('  · 进入试玩');

// 3. 开局抉择：谨慎行事
await click('[data-play-choice="careful"]', 1500);
console.log('  · 抉择：谨慎行事');

// 4. 观察两次
await click('[data-play-choice="observe"]', 1300);
await click('[data-play-choice="observe"]', 1300);
console.log('  · 观察两次');

// 5. 硬闯到结束
for (let i = 0; i < 8; i += 1) {
  const state = await evaluate(`(() => {
    if (document.querySelector('.play-ending')) return 'ended';
    const btn = document.querySelector('[data-play-choice="force"]') || document.querySelector('[data-play-choice="bold"]');
    if (btn) { btn.click(); return 'clicked'; }
    return 'stuck';
  })()`);
  if (state !== 'clicked') break;
  await sleep(1000);
}
console.log('  · 推进到结算');

// 6. 停在结局屏，给观众看结果
await sleep(2600);

// 7. 展示战绩 / 回放入口
await evaluate(`(() => {
  const el = document.querySelector('#play-record');
  if (el) el.scrollIntoView({ block: 'center' });
  return true;
})()`);
await sleep(2000);

const captured = frames.length;
await send('Page.stopScreencast');
ws.close();
chrome.kill();
await sleep(300);

console.log(`== 抓到 ${captured} 帧 ==`);

/* ── 合成 ───────────────────────────────────────────────── */

if (captured < 10) {
  console.error('帧太少，录制失败');
  process.exit(1);
}

// 写帧 + 按时间戳算每帧时长
const listLines = [];
const base = frames[0].ts;
for (let i = 0; i < frames.length; i += 1) {
  const name = `f${String(i).padStart(5, '0')}.jpg`;
  writeFileSync(join(work, name), Buffer.from(frames[i].data, 'base64'));
  const next = frames[i + 1] ? frames[i + 1].ts : frames[i].ts + 0.6;
  const dur = Math.min(1.5, Math.max(0.04, next - frames[i].ts));
  listLines.push(`file '${name}'`, `duration ${dur.toFixed(3)}`);
}
const total = frames[frames.length - 1].ts - base;
console.log(`== 时长约 ${total.toFixed(1)} 秒，开始合成 ==`);

// concat demuxer 需要最后一行重复一次末帧
listLines.push(`file '${`f${String(frames.length - 1).padStart(5, '0')}.jpg`}'`);
writeFileSync(join(work, 'list.txt'), listLines.join('\n'), 'utf8');

await new Promise((ok, reject) => {
  const ff = spawn(
    'ffmpeg',
    [
      '-y',
      '-f', 'concat',
      '-safe', '0',
      '-i', join(work, 'list.txt'),
      '-vf', 'fps=30,scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p',
      '-c:v', 'libx264',
      '-preset', 'medium',
      '-crf', '23',
      '-movflags', '+faststart',
      OUT,
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] }
  );
  let err = '';
  ff.stderr.on('data', (d) => {
    err += d.toString();
  });
  ff.on('close', (code) => (code === 0 ? ok() : reject(new Error(err.slice(-800)))));
});

try {
  rmSync(work, { recursive: true, force: true });
  rmSync(profile, { recursive: true, force: true });
} catch {
  /* ignore */
}

console.log(`✅ 输出：${OUT}`);
