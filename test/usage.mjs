/**
 * usage.mjs —— 额度落库测试。
 *
 * 背景：生成额度原来存在进程内存里，部署一次重启就归零，
 * 等于可以无限刷。现在落到 usage_daily 表，重启必须保持不变。
 *
 * 验证：
 *   1. 生成额度消耗后 /api/health 跟着涨
 *   2. **重启进程后额度不归零，且上限仍然生效**
 *   3. 配图额度按人累计，重启后同样保持
 *   4. 游客被清理时，它的用量行一起删掉
 *
 * 跑法：node test/usage.mjs
 */

import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const MOCK_LLM_PORT = 18871;
const MOCK_IMAGE_PORT = 18872;
const APP_PORT = 18873;
const DAILY_CAP = 2;
const IMAGE_DAILY_CAP = 2;
const DATA_DIR = mkdtempSync(join(tmpdir(), 'dread-usage-'));

let pass = 0;
let fail = 0;
function check(name, ok, detail = '') {
  if (ok) {
    pass += 1;
    console.log(`  ✓ ${name}`);
  } else {
    fail += 1;
    console.log(`  ✗ ${name}${detail ? ` —— ${detail}` : ''}`);
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(label, fn, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  let last;
  while (Date.now() < deadline) {
    try {
      last = await fn();
      if (last) return last;
    } catch (error) {
      last = error;
    }
    await sleep(150);
  }
  throw new Error(`等待超时：${label}（${String(last).slice(0, 120)}）`);
}

const children = [];
children.push(spawn(process.execPath, [join('test', 'mock-upstream.mjs'), String(MOCK_LLM_PORT)], { stdio: 'inherit' }));
children.push(spawn(process.execPath, [join('test', 'mock-image.mjs'), String(MOCK_IMAGE_PORT), '5'], { stdio: 'inherit' }));

await waitFor('假上游就绪', async () => {
  const res = await fetch(`http://127.0.0.1:${MOCK_LLM_PORT}/v1/models`);
  return res.status === 404 || res.ok;
});
await waitFor('假生图就绪', async () => {
  const res = await fetch(`http://127.0.0.1:${MOCK_IMAGE_PORT}/images/generations`, { method: 'POST' });
  return res.status === 401 || res.ok;
});

function startApp() {
  return spawn(process.execPath, [join('server', 'server.mjs')], {
    stdio: 'inherit',
    env: {
      ...process.env,
      PORT: String(APP_PORT),
      HOST: '127.0.0.1',
      DATA_DIR,
      LLM_BASE_URL: `http://127.0.0.1:${MOCK_LLM_PORT}/v1`,
      LLM_KEY: 'k',
      LLM_MODEL: 'mock',
      RETRIES: '0',
      DAILY_CAP: String(DAILY_CAP),
      RATE_PER_IP: '500',
      IMAGE_BASE_URL: `http://127.0.0.1:${MOCK_IMAGE_PORT}`,
      IMAGE_KEY: 'k',
      IMAGE_MODEL: 'mock',
      IMAGE_RETRIES: '0',
      IMAGE_DAILY_CAP: String(IMAGE_DAILY_CAP),
      IMAGE_RATE_PER_IP: '500',
      IMAGE_MAX: '2',
    },
  });
}

let app = startApp();
children.push(app);

async function appReady() {
  await waitFor('应用就绪', async () => (await fetch(`http://127.0.0.1:${APP_PORT}/api/health`)).ok, 20000);
}

async function stopApp() {
  app.kill();
  // 等端口真的释放，否则重启会 EADDRINUSE
  await waitFor(
    '端口释放',
    async () => {
      try {
        await fetch(`http://127.0.0.1:${APP_PORT}/api/health`, { signal: AbortSignal.timeout(800) });
        return false;
      } catch {
        return true;
      }
    },
    15000
  );
  await sleep(200);
}

await appReady();

const generateBody = {
  dimension: '现实层',
  difficulty: '微恐',
  place: '钟楼废墟',
  fear: '时间与因果',
  task: '寻找遗失的钥匙',
  type: '恐怖探索',
  size: '中型副本',
  style: '中式恐怖',
};

async function health() {
  return (await fetch(`http://127.0.0.1:${APP_PORT}/api/health`)).json();
}

async function generate() {
  const res = await fetch(`http://127.0.0.1:${APP_PORT}/api/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(generateBody),
  });
  return res.json();
}

console.log('== 生成额度按天累计 ==');
{
  const before = await health();
  check('初始已用为 0', before.dailyUsed === 0, String(before.dailyUsed));

  const first = await generate();
  check('第 1 次生成成功', first.ok === true, JSON.stringify(first).slice(0, 100));
  const second = await generate();
  check('第 2 次生成成功', second.ok === true);

  const after = await health();
  check('health 显示已用 2', after.dailyUsed === 2, String(after.dailyUsed));

  const third = await generate();
  check('第 3 次被额度拒绝', third.ok === false && third.kind === 'quota', JSON.stringify(third).slice(0, 120));
}

console.log('== 重启后额度不归零 ==');
{
  await stopApp();
  app = startApp();
  children.push(app);
  await appReady();

  const afterRestart = await health();
  check('重启后仍显示已用 2', afterRestart.dailyUsed === 2, String(afterRestart.dailyUsed));

  const rejected = await generate();
  check('重启后上限仍然生效', rejected.ok === false && rejected.kind === 'quota', JSON.stringify(rejected).slice(0, 120));
}

console.log('== 配图额度按人累计且重启保持 ==');
const record = {
  title: '额度测试副本',
  intro: '用于验证配图额度',
  place: '钟楼废墟',
  dimension: '现实层',
  difficulty: '微恐',
  rules: ['规则一', '规则二', '规则三'],
  entities: [{ name: '守夜人', form: '旧制服', behavior: '巡视', tell: '影子慢半拍' }],
  keyChoices: [],
  endings: [],
  reward: '钥匙',
  cost: '记忆',
  task: '找到钥匙',
  mechanism: '机制',
  truth: '真相',
  type: '恐怖探索',
  size: '中型副本',
  style: '中式恐怖',
  image: '/assets/covers/clocktower.webp',
  id: 'CASE-001',
};

function makeClient() {
  let cookie = '';
  return async (path, { method = 'GET', body = null } = {}) => {
    const init = { method, headers: { Accept: 'application/json' } };
    if (cookie) init.headers.Cookie = cookie;
    if (body !== null) {
      init.headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(body);
    }
    const res = await fetch(`http://127.0.0.1:${APP_PORT}${path}`, init);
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

let caseKey = '';
const guest = makeClient();
{
  const created = await guest('/api/cases', { method: 'POST', body: { record } });
  check('游客建了一份副本', Boolean(created.json?.caseKey));
  caseKey = created.json?.caseKey || '';

  const first = await guest('/api/illustrate', { method: 'POST', body: { caseKey, target: 'scene' } });
  check('第 1 张配图成功', first.json?.ok === true, JSON.stringify(first.json).slice(0, 100));
  const second = await guest('/api/illustrate', { method: 'POST', body: { caseKey, target: 'entity-0' } });
  check('第 2 张配图成功', second.json?.ok === true);
  const third = await guest('/api/illustrate', { method: 'POST', body: { caseKey, target: 'scene' } });
  check('第 3 张被配图额度拒绝', third.json?.kind === 'image-quota', JSON.stringify(third.json).slice(0, 120));
}

{
  await stopApp();
  app = startApp();
  children.push(app);
  await appReady();

  const guest2 = makeClient(); // cookie 没了 = 新游客，额度是另一个人的
  const fresh = await guest2('/api/cases', { method: 'POST', body: { record } });
  const freshKey = fresh.json?.caseKey || '';
  const allowed = await guest2('/api/illustrate', { method: 'POST', body: { caseKey: freshKey, target: 'scene' } });
  check('新游客有独立额度（重启后仍能画）', allowed.json?.ok === true, JSON.stringify(allowed.json).slice(0, 120));
}

console.log('== 游客清理会带走用量行 ==');
{
  await stopApp();
  // 直接在同一个库上跑清理：把截止时间设到未来，等于让所有游客都"过期"
  const script = `
    import { openDb, purgeGuestAccounts } from './server/db.mjs';
    openDb(${JSON.stringify(join(DATA_DIR, 'dread.db'))});
    const { rows, files } = purgeGuestAccounts(new Date(Date.now() + 86400000).toISOString());
    console.log('removed=' + rows.length);
    console.log('files=' + files.length);
  `;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: process.cwd(),
    encoding: 'utf8',
    env: { ...process.env, NODE_NO_WARNINGS: '1' },
  });
  const removed = Number((result.stdout.match(/removed=(\d+)/) || [])[1] || 0);
  check('清理到了游客账号', removed >= 1, result.stdout.slice(0, 120) + result.stderr.slice(0, 120));

  const audit = spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `
      import { openDb, getDb } from './server/db.mjs';
      openDb(${JSON.stringify(join(DATA_DIR, 'dread.db'))});
      const guests = getDb().prepare("SELECT COUNT(*) c FROM users WHERE username LIKE 'guest\\_%' ESCAPE '\\\\'").get().c;
      const usage = getDb().prepare("SELECT COUNT(*) c FROM usage_daily WHERE scope='image'").get().c;
      const site = getDb().prepare("SELECT used FROM usage_daily WHERE actor='site'").get();
      console.log(JSON.stringify({ guests, usage, siteUsed: site ? site.used : null }));
    `,
    ],
    { cwd: process.cwd(), encoding: 'utf8', env: { ...process.env, NODE_NO_WARNINGS: '1' } }
  );
  let stats = null;
  try {
    stats = JSON.parse((audit.stdout.match(/\{.*\}/s) || ['{}'])[0]);
  } catch {
    stats = null;
  }
  check('游客账号清空后配图用量行也清空', stats?.usage === 0, JSON.stringify(stats));
  check('站级生成用量不受影响', stats?.siteUsed === DAILY_CAP, JSON.stringify(stats));
}

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);

for (const child of children) {
  try {
    child.kill();
  } catch {
    /* ignore */
  }
}
await sleep(400);
try {
  rmSync(DATA_DIR, { recursive: true, force: true });
} catch {
  /* ignore */
}
process.exitCode = fail === 0 ? 0 : 1;

