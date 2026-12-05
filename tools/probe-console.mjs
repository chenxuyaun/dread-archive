/**
 * probe-console.mjs —— 在线上点一次生成，抓"构造过程正在滚"的截图。
 *
 * 用途：确认流式日志在真实环境（真模型、真 nginx）里确实逐段到达，
 * 而不是被中间层缓冲到最后一次性吐出。
 *
 * 用法：node tools/probe-console.mjs [--shot 输出.png] [--wait 秒]
 */

import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const argv = process.argv.slice(2);
const shotIndex = argv.indexOf('--shot');
const shotPath = shotIndex >= 0 ? argv[shotIndex + 1] : join(tmpdir(), 'probe-console.png');
const waitIndex = argv.indexOf('--wait');
const waitSeconds = waitIndex >= 0 ? Number(argv[waitIndex + 1] || 6) : 6;

const url = 'https://horror.yuncai.site/';
const DEBUG_PORT = 9777;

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
const profile = mkdtempSync(join(tmpdir(), 'probe-console-'));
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

console.log('== 点击生成 ==');
await evaluate(`document.querySelector("#generate-button").click()`);

// 采样几次，确认日志在长（数字在变大），而不是一次性出现
const samples = [];
for (let i = 0; i < 6; i++) {
  await sleep(700);
  const n = await evaluate(`document.querySelector("#console-body")?.textContent?.length || 0`);
  const stage = await evaluate(`Array.from(document.querySelectorAll("#console-stages .stage-chip")).map(c=>c.textContent).join(" | ")`);
  samples.push({ n, stage });
  console.log(`   ${((i + 1) * 0.7).toFixed(1)}s  字符 ${n}  阶段 [${stage}]`);
}

const growing = samples.filter((s, i) => i > 0 && s.n > samples[i - 1].n).length;
console.log(`   增长次数：${growing}（>0 说明流式确实在逐段到达）`);

console.log(`== 等 ${waitSeconds}s 后截图 ==`);
await sleep(waitSeconds * 1000);

// --until content：等到正文（中文 JSON）开始流出再截图，比按时间猜更可靠
if (argv.includes('--until')) {
  console.log('   等待正文开始流出…');
  for (let i = 0; i < 120; i++) {
    const ok = await evaluate(`Boolean(document.querySelector(".console-stream.is-content"))`);
    if (ok) break;
    await sleep(1000);
  }
}

const shot = await send('Page.captureScreenshot', { format: 'png' });
writeFileSync(shotPath, Buffer.from(shot.data, 'base64'));
console.log(`截图: ${shotPath}`);

const snapshot = await evaluate(`(() => ({
  state: document.querySelector("#generate-status")?.dataset.state,
  consoleChars: document.querySelector("#console-body")?.textContent?.length || 0,
  hasReasoning: Boolean(document.querySelector(".console-stream.is-reasoning")),
  hasContent: Boolean(document.querySelector(".console-stream.is-content")),
  stages: Array.from(document.querySelectorAll("#console-stages .stage-chip")).map(c => c.textContent),
  tail: (document.querySelector("#console-body")?.textContent || "").slice(-220),
}))()`);
console.log(JSON.stringify(snapshot, null, 2));

ws.close();
chrome.kill();
await sleep(300);
try {
  rmSync(profile, { recursive: true, force: true });
} catch {
  /* ignore */
}
