/**
 * probe-share.mjs —— 线上验证分享链接。
 *
 * 模拟两个浏览器：
 *   A：注册账号 → 保存副本 → 配一张图 → 创建分享
 *   B：全新无 cookie 的浏览器打开 /s/<token>
 *
 * 用法：node tools/probe-share.mjs [--shot 输出.png]
 */

import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const argv = process.argv.slice(2);
const shotIndex = argv.indexOf('--shot');
const shotPath = shotIndex >= 0 ? argv[shotIndex + 1] : join(tmpdir(), 'probe-share.png');

const BASE = 'https://horror.yuncai.site';
const DEBUG_PORT = 9933;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ── A：用 API 建账号、建副本、配图、分享 ── */

function client() {
  let cookie = '';
  return async (path, { method = 'GET', body = null } = {}) => {
    const init = { method, headers: { Accept: 'application/json', Origin: BASE } };
    if (cookie) init.headers.Cookie = cookie;
    if (body !== null) {
      init.headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(body);
    }
    const res = await fetch(`${BASE}${path}`, init);
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
    return { status: res.status, json };
  };
}

const record = {
  title: '钟楼废墟的第九次回声',
  intro:
    '你站在钟楼废墟前，手里攥着一把生锈的钥匙和一张写着你名字的值班表。这里的一切都熟悉得不像第一次来——墙上的日历停在同一个日期，钟摆明明在动，却没有声音。',
  place: '钟楼废墟',
  dimension: '现实层',
  difficulty: '微恐',
  fear: '时间与因果',
  task: '在第九次钟响前找到值班簿并离开',
  mechanism: '每九分钟走廊重置一次，只有月光照到的楼梯不会变。',
  rules: ['第一声钟响时先看值班簿', '沿有月光的楼梯下行', '不要走进亮着灯的钟室'],
  truth: '报时机关是老钟匠留下的，用来确认晚归的人有没有离开。',
  entities: [
    { name: '值夜人', form: '穿旧制服，帽檐下没有五官', behavior: '沿环形楼梯巡视', tell: '影子比身体慢半拍' },
    { name: '刻字者', form: '无实体，只以刻痕出现', behavior: '每轮多刻一行', tell: '最新一行笔迹最用力' },
  ],
  keyChoices: [{ choice: '先看值班簿还是先去钟室', consequence: '先看簿子能拿到真实日期' }],
  endings: [
    { title: '准点离场', condition: '第二次钟响前下楼', text: '你推开门，路灯刚好亮起。' },
    { title: '成为管理员', condition: '走进亮灯的钟室', text: '你发现自己开始记录别人的名字。' },
  ],
  reward: '黄铜钥匙',
  cost: '忘掉这九分钟',
  type: '恐怖探索',
  size: '中型副本',
  style: '中式恐怖',
  image: '/assets/covers/clocktower.webp',
  label: '中型副本 · 新手·微恐 · 中式恐怖',
  id: 'CASE-888',
};

const a = client();
const uname = `share${Math.floor(Math.random() * 900000 + 100000)}`;

console.log(`== A：注册 ${uname} ==`);
const reg = await a('/api/auth/register', { method: 'POST', body: { username: uname, password: 'probe-pass-123' } });
if (!reg.json?.ok) {
  console.error('注册失败', reg.json);
  process.exit(1);
}

console.log('== A：保存副本 ==');
const created = await a('/api/cases', { method: 'POST', body: { record } });
const caseKey = created.json?.caseKey;
console.log(`   caseKey=${caseKey}`);
if (!caseKey) process.exit(1);

console.log('== A：配一张场景图（真实生图，约 1 分钟）==');
const art = await a('/api/illustrate', { method: 'POST', body: { caseKey, target: 'scene' } });
console.log(`   ${art.json?.ok ? '成功' : `失败：${JSON.stringify(art.json).slice(0, 100)}`}`);

console.log('== A：创建分享 ==');
const share = await a(`/api/cases/${caseKey}/share`, { method: 'POST' });
const token = share.json?.token;
console.log(`   ${share.json?.ok ? `token=${token.slice(0, 10)}… path=${share.json.path}` : JSON.stringify(share.json)}`);
if (!token) process.exit(1);

console.log('== B：无 cookie 直接读公开接口 ==');
const pub = await fetch(`${BASE}/api/shared/${token}`);
const pubJson = await pub.json();
console.log(`   HTTP=${pub.status} 标题=${pubJson?.record?.title} 配图=${(pubJson?.art || []).length} 张 分享者=${pubJson?.ownerName}`);

/* ── B：用全新 profile 的浏览器打开短链 ── */

const candidates = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  `${process.env.LOCALAPPDATA}/Google/Chrome/Application/chrome.exe`,
];
const chromePath = candidates.find((p) => p && existsSync(p));
if (!chromePath) {
  console.log('找不到 Chrome，跳过截图');
  process.exit(0);
}

const profile = mkdtempSync(join(tmpdir(), 'probe-share-'));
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
await send('Page.navigate', { url: `${BASE}/s/${token}` });
await sleep(4000);

const state = await evaluate(`(() => {
  const sidebar = document.querySelector(".sidebar");
  const img = document.querySelector("#case-image");
  return {
    url: location.href,
    shareMode: document.body.dataset.shareMode === "true",
    sidebarHidden: sidebar ? getComputedStyle(sidebar).display === "none" : null,
    title: document.querySelector("#case-title")?.textContent,
    owner: document.querySelector("#draft-label")?.textContent,
    coverGenerated: Boolean(img && img.src.includes("/api/shared/")),
    coverLoaded: Boolean(img && img.naturalWidth > 0),
    hasSave: Boolean(document.querySelector('[data-action="save"]')),
    hasRedo: Boolean(document.querySelector("[data-redo]")),
    artImages: document.querySelectorAll("#case-art img").length,
  };
})()`);
console.log('== B：渲染结果 ==');
console.log(JSON.stringify(state, null, 2));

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

const ok =
  state.shareMode &&
  state.sidebarHidden &&
  state.title === record.title &&
  state.hasSave === false &&
  state.hasRedo === false;
console.log(ok ? '\n✅ 陌生人能只读查看，且没有任何编辑入口' : '\n❌ 分享页异常');
process.exitCode = ok ? 0 : 1;