/**
 * probe-account.mjs —— 用真实账号登录线上站点，打开一份云端副本并截图。
 *
 * 用途：确认"登录 → 云端档案 → 副本配图"这条路径在线上真的能用，
 * 而不只是测试环境里通过。
 *
 * 用法：
 *   node tools/probe-account.mjs <用户名> <密码> [--shot 输出.png]
 *
 * 注意：会真的登录一次。密码只在本进程内存里用，不落盘、不打印。
 */

import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const argv = process.argv.slice(2);
const shotIndex = argv.indexOf('--shot');
const shotPath = shotIndex >= 0 ? argv[shotIndex + 1] : join(tmpdir(), 'probe-account.png');
const positional = argv.filter((a, i) => {
  if (a.startsWith('--')) return false;
  if (shotIndex >= 0 && i === shotIndex + 1) return false;
  return true;
});

const username = positional[0];
const password = positional[1];
if (!username || !password) {
  console.error('用法：node tools/probe-account.mjs <用户名> <密码> [--shot x.png]');
  process.exit(1);
}

const url = 'https://horror.yuncai.site/';
const DEBUG_PORT = 9666;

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
const profile = mkdtempSync(join(tmpdir(), 'probe-acct-'));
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

// 首次访问会弹引导层，挡住后面的所有点击；截图前先关掉
await evaluate(`document.querySelector('[data-welcome="start"]')?.click()`);
await sleep(300);

console.log('== 登录 ==');
await evaluate(`document.querySelector('[data-nav="account"]').click()`);
await sleep(800);
await evaluate(`(() => {
  document.querySelector("#auth-username").value = ${JSON.stringify(username)};
  document.querySelector("#auth-password").value = ${JSON.stringify(password)};
  document.querySelector("#auth-form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  return true;
})()`);

for (let i = 0; i < 40; i++) {
  const name = await evaluate(`document.querySelector("#profile-name")?.textContent`);
  if (name && name !== '未登录') {
    console.log(`   登录成功：${name}`);
    break;
  }
  await sleep(300);
}

console.log('== 打开云端副本 ==');
await evaluate(`document.querySelector('[data-nav="cases"]').click()`);
await sleep(1200);

const cardInfo = await evaluate(`(() => {
  const card = Array.from(document.querySelectorAll(".library-card")).find((c) => c.dataset.kind === "cloud");
  if (!card) return null;
  return { title: card.querySelector("h2")?.textContent, key: card.dataset.caseKey };
})()`);
console.log(`   云端副本：${JSON.stringify(cardInfo)}`);

if (!cardInfo) {
  console.log('   没有云端副本可打开，只截档案库');
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(shotPath, Buffer.from(shot.data, 'base64'));
  console.log(`截图: ${shotPath}`);
  ws.close();
  chrome.kill();
  process.exit(0);
}

await evaluate(`(() => {
  const card = Array.from(document.querySelectorAll(".library-card")).find((c) => c.dataset.kind === "cloud");
  card.querySelector("[data-open]").click();
  return true;
})()`);
await sleep(2500);

console.log('== 等待配图挂回 ==');
for (let i = 0; i < 20; i++) {
  const ready = await evaluate(`(() => {
    const img = document.querySelector('[data-art-target="scene"] img');
    return Boolean(img && !img.hidden);
  })()`);
  if (ready) {
    console.log('   场景图已挂回');
    break;
  }
  await sleep(400);
}

const state = await evaluate(`(() => ({
  title: document.querySelector("#case-title")?.textContent,
  artOn: document.querySelector("#art-block")?.dataset.arts,
  sceneReady: Boolean(document.querySelector('[data-art-target="scene"] img')?.hidden === false),
  entities: document.querySelectorAll(".art-entity").length,
  progress: document.querySelector("#art-progress")?.textContent,
}))()`);
console.log(`   状态：${JSON.stringify(state)}`);

// 可选：截图前点一个按钮（比如打开编辑抽屉）
const clickArg = argv.indexOf("--click");
const clickSelector = clickArg >= 0 ? argv[clickArg + 1] : "";
if (clickSelector) {
  const clicked = await evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(clickSelector)});
    if (el) el.click();
    return Boolean(el);
  })()`);
  console.log(`   点击 ${clickSelector}: ${clicked}`);
  await sleep(900);
}

// 可选：进试玩并一路强闯到结算，看结局屏（含战绩行）
if (argv.includes("--play")) {
  await evaluate(`document.querySelector('[data-action="play"]')?.click()`);
  await sleep(800);
  for (let i = 0; i < 20; i += 1) {
    if (await evaluate(`Boolean(document.querySelector(".play-ending"))`)) break;
    await evaluate(`(() => {
      const pick = document.querySelector('[data-play-choice="force"]')
        || document.querySelector('[data-play-choice="bold"]')
        || document.querySelector('[data-play-choice="observe"]');
      pick?.click();
      return Boolean(pick);
    })()`);
    await sleep(350);
  }
  for (let i = 0; i < 20; i += 1) {
    const text = await evaluate(`document.querySelector("#play-record")?.textContent || ""`);
    if (/已记录/.test(text)) break;
    await sleep(400);
  }
  console.log(`   结局：${await evaluate(`document.querySelector(".play-ending h2")?.textContent`)}`);
  console.log(`   战绩：${await evaluate(`document.querySelector("#play-record")?.textContent`)}`);

  // 可选：接着点一条「回放」
  if (argv.includes("--replay")) {
    const clicked = await evaluate(`(() => {
      const el = document.querySelector("[data-replay-id]");
      if (el) el.click();
      return Boolean(el);
    })()`);
    await sleep(900);
    // 推进两步，让回放不是停在开局
    await evaluate(`document.querySelector('[data-replay="next"]')?.click()`);
    await sleep(300);
    await evaluate(`document.querySelector('[data-replay="next"]')?.click()`);
    await sleep(400);
    console.log(`   回放：${clicked} 进度=${await evaluate(`document.querySelector(".replay-progress")?.textContent`)} 视图=${await evaluate(`document.body.dataset.currentView`)}`);
  }
}

// 可选：验证「刷新后接着玩」——动一步、刷新、再点试玩，看回合数
if (argv.includes("--resume-check")) {
  await evaluate(`document.querySelector('[data-action="play"]')?.click()`);
  await sleep(700);
  // 先走一步（开局是抉择回合，选"谨慎"）
  await evaluate(`(document.querySelector('[data-play-choice="careful"]') || document.querySelector('[data-play-choice="observe"]'))?.click()`);
  await sleep(500);
  const beforeReload = await evaluate(`document.querySelector(".play-sub")?.textContent`);
  await send("Page.navigate", { url });
  await sleep(2500);
  // 刷新后默认停在样例副本：要先打开自己的云端副本，存档才命中同一个 key
  await evaluate(`document.querySelector('[data-nav="cases"]')?.click()`);
  await sleep(1200);
  await evaluate(`(() => {
    const card = Array.from(document.querySelectorAll(".library-card")).find((c) => c.dataset.kind === "cloud");
    card?.querySelector("[data-open]")?.click();
    return Boolean(card);
  })()`);
  await sleep(1500);
  await evaluate(`document.querySelector('[data-action="play"]')?.click()`);
  await sleep(1200);
  const afterReload = await evaluate(`document.querySelector(".play-sub")?.textContent`);
  console.log(`   刷新前：${beforeReload}`);
  console.log(`   刷新后：${afterReload}`);
  console.log(`   是否接着玩：${String(afterReload || "").includes("第 2 回合") ? "是" : "否"}`);
}

// 可选：切到账号页再截图（看创作总览）
if (argv.includes('--account')) {
  await evaluate(`document.querySelector('[data-nav="account"]')?.click()`);
  await sleep(2000);
  const stats = await evaluate(`document.querySelectorAll('.overview-item').length`);
  console.log(`   账号总览：${stats} 项`);
}

// 可选：切到战绩册再截图
if (argv.includes('--playbook')) {
  await evaluate(`document.querySelector('[data-nav="playbook"]')?.click()`);
  await sleep(1800);
  const rows = await evaluate(`document.querySelectorAll('.playbook-row').length`);
  console.log(`   战绩册：${rows} 行`);
}

// 把结局图鉴滚进视野，截图才看得到
await evaluate(`(() => {
  const el = document.querySelector('#case-collection');
  if (el && !el.hidden) el.scrollIntoView({ block: 'center' });
  return true;
})()`);
await sleep(600);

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





