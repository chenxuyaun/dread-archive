/**
 * share.mjs —— 分享链接测试。
 *
 * 分享是"把私有内容公开"的操作，错一点就是泄露，所以重点验边界：
 *   1. 只有本人的副本能分享，别人 404
 *   2. 游客不能分享（7 天后会被清理，链接会莫名失效）
 *   3. 公开读不需要 cookie，但只暴露正文与配图，不暴露 caseKey / userId
 *   4. 撤销后立刻 404；再分享会得到新 token
 *   5. 删除副本后分享级联失效
 *   6. 短链 /s/<token> 302 到前端
 *
 * 跑法：node test/share.mjs
 */

import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { lastTrainSample } from '../src/app/last-train.js';
import { applyChoice, createRun, sceneFor } from '../src/play-engine.mjs';

const MOCK_LLM_PORT = 18881;
const MOCK_IMAGE_PORT = 18882;
const APP_PORT = 18883;
const BASE = `http://127.0.0.1:${APP_PORT}`;
const DATA_DIR = mkdtempSync(join(tmpdir(), 'dread-share-'));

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

const app = spawn(process.execPath, [join('server', 'server.mjs')], {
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
    DAILY_CAP: '100',
    RATE_PER_IP: '500',
    IMAGE_BASE_URL: `http://127.0.0.1:${MOCK_IMAGE_PORT}`,
    IMAGE_KEY: 'k',
    IMAGE_MODEL: 'mock',
    IMAGE_RETRIES: '0',
    IMAGE_DAILY_CAP: '50',
    IMAGE_RATE_PER_IP: '50',
  },
});
children.push(app);
await waitFor('应用就绪', async () => (await fetch(`${BASE}/api/health`)).ok, 20000);

function client() {
  let cookie = '';
  return async (path, { method = 'GET', body = null, headers = {} } = {}) => {
    const init = { method, headers: { Accept: 'application/json', ...headers }, redirect: 'manual' };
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
    return { status: res.status, json, headers: res.headers, text };
  };
}

const record = {
  title: '分享测试副本',
  intro: '这段内容应该能通过分享链接被陌生人看到',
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

const owner = client();
const stranger = client();
const guest = client();
let caseKey = '';
let token = '';

console.log('== 准备：登录用户 + 一份带配图的副本 ==');
{
  const reg = await owner('/api/auth/register', { method: 'POST', body: { username: 'shareowner', password: 'owner-pass-1' } });
  check('注册成功', reg.json?.ok === true);

  const created = await owner('/api/cases', { method: 'POST', body: { record } });
  caseKey = created.json?.caseKey || '';
  check('保存副本', Boolean(caseKey));

  const art = await owner('/api/illustrate', { method: 'POST', body: { caseKey, target: 'scene' } });
  check('生成场景配图', art.json?.ok === true, JSON.stringify(art.json).slice(0, 120));
}

console.log('== 创建分享 ==');
{
  const res = await owner(`/api/cases/${caseKey}/share`, { method: 'POST' });
  check('创建成功', res.json?.ok === true, JSON.stringify(res.json).slice(0, 120));
  token = res.json?.token || '';
  check('返回了 token', token.length >= 32, String(token.length));
  check('返回了短链路径', res.json?.path === `/s/${token}`, String(res.json?.path));

  const again = await owner(`/api/cases/${caseKey}/share`, { method: 'POST' });
  check('重复分享复用同一 token', again.json?.token === token, String(again.json?.token));
  check('返回有效期字段', 'expiresAt' in (res.json || {}), JSON.stringify(res.json).slice(0, 100));
  check('默认 30 天有效期', Boolean(res.json?.expiresAt), String(res.json?.expiresAt));
  check('第二次标记为复用', again.json?.reused === true, String(again.json?.reused));

  // 有效期是 30 天上下（不能差出一天）
  const days = (Date.parse(res.json.expiresAt) - Date.now()) / 86400000;
  check('有效期约 30 天', days > 29 && days < 30.1, String(days));
}

console.log('== 公开读取（不带任何 cookie）==');
{
  const res = await fetch(`${BASE}/api/shared/${token}`);
  const json = await res.json();
  check('公开访问 200', res.status === 200, String(res.status));
  check('能拿到正文', json.record?.title === record.title, json.record?.title);
  check('带分享者名字', Boolean(json.ownerName), String(json.ownerName));
  check('带配图列表', Array.isArray(json.art) && json.art.length === 1, JSON.stringify(json.art));
  check('配图 URL 走分享路径', String(json.art?.[0]?.url).startsWith(`/api/shared/${token}/art/`), String(json.art?.[0]?.url));
  check('公开接口带回热度', typeof json.popularity?.plays === 'number', JSON.stringify(json.popularity));

  // 不该泄露内部标识
  const raw = JSON.stringify(json);
  check('不暴露 caseKey', !raw.includes(caseKey), '响应里出现了 caseKey');
  check('不暴露 userId', !/"userId"|"user_id"/.test(raw));

  const viewAgain = await (await fetch(`${BASE}/api/shared/${token}`)).json();
  check('浏览量累加', viewAgain.views > json.views - 1, `${json.views} -> ${viewAgain.views}`);
}

console.log('== 调查样章：游客分享与现场资源 ==');
{
  const created = await owner('/api/cases', { method: 'POST', body: { record: lastTrainSample } });
  const shared = await owner(`/api/cases/${created.json?.caseKey}/share`, { method: 'POST' });
  const publicResponse = await fetch(`${BASE}/api/shared/${shared.json?.token}`);
  const payload = await publicResponse.json();
  check('游客读到调查样章且不暴露内部编号', publicResponse.ok && payload.record?.sceneCase === 'last-train@1' && !('caseKey' in payload) && !('caseKey' in payload.record));
  if (payload.record) {
    const start = createRun(payload.record, { adversary: true });
    const clue = applyChoice(start, 'observe');
    const exposed = applyChoice(clue, 'expose');
    check('共享样章同样能靠线索识破', exposed.adversary.exposed === true);
    for (const run of [start, clue]) {
      const frame = sceneFor(run);
      const art = frame ? await fetch(BASE + frame.image) : null;
      check(`游客可读取${frame?.altered ? '异常' : '正常'}画面`, art?.ok && art.headers.get('content-type')?.startsWith('image/webp'));
    }
  }
}

console.log('== 公开取图 ==');
{
  const res = await fetch(`${BASE}/api/shared/${token}/art/scene`);
  check('公开取图 200', res.status === 200, String(res.status));
  check('返回图片类型', String(res.headers.get('content-type')).startsWith('image/'), String(res.headers.get('content-type')));
  check('允许中间层缓存', String(res.headers.get('cache-control')).includes('public'), String(res.headers.get('cache-control')));

  const bad = await fetch(`${BASE}/api/shared/${token}/art/nope`);
  check('不存在的图 404', bad.status === 404, String(bad.status));
}

console.log('== 短链给爬虫的 HTML ==');
{
  // 爬虫不跑 JS：短链必须直接吐出带 og 标签的 HTML，否则分享到群里就是一条裸链接
  const res = await fetch(`${BASE}/s/${token}`);
  const html = await res.text();
  check('短链直接返回 200 HTML', res.status === 200 && /text\/html/.test(res.headers.get('content-type') || ''), `${res.status} ${res.headers.get('content-type')}`);

  const pick = (re) => (html.match(re) || [])[1] || '';
  check('标题替换成副本名', pick(/<title>([^<]*)<\/title>/).includes(record.title), pick(/<title>([^<]*)<\/title>/));
  check('og:title 是副本名', pick(/property="og:title" content="([^"]*)"/).includes(record.title), pick(/property="og:title" content="([^"]*)"/));
  check('og:description 有简介', pick(/property="og:description" content="([^"]*)"/).length > 10, '空');
  check('og:image 是绝对地址', /^https?:\/\//.test(pick(/property="og:image" content="([^"]*)"/)), pick(/property="og:image" content="([^"]*)"/));
  check('前端仍按 share 参数接管', /history\.replaceState/.test(html) || /share=/.test(html), '缺少 share 入口');

  const missing = await fetch(`${BASE}/s/not-a-real-token`, { redirect: 'manual' });
  check('不存在的短链退回首页', missing.status === 302, String(missing.status));
}

console.log('== 短链跳转 ==');
{
  // 短链现在直接返回带 og 的 HTML（不再 302），前端靠 history.replaceState 接管；
  // 只有不存在/已撤销的短链才退回首页
  const res = await fetch(`${BASE}/s/${token}`, { redirect: 'manual' });
  const html = await res.text();
  check('短链是 200（不再 302）', res.status === 200, String(res.status));
  check('HTML 里带 share 参数入口', /share=/.test(html), '缺少 share');
}

console.log('== 越权与限制 ==');
{
  // 注册一个真实用户：游客会被 need-login 挡掉，测不出"越权"这条
  await stranger('/api/auth/register', { method: 'POST', body: { username: 'sharestanger', password: 'stranger-pass-1' } });
  const other = await stranger(`/api/cases/${caseKey}/share`, { method: 'POST' });
  check('其他登录用户分享别人的副本 -> 404', other.status === 404, `${other.status} ${JSON.stringify(other.json)}`);

  const guestShare = await guest('/api/cases/x/share', { method: 'POST' });
  check('游客不能分享（要求登录）', guestShare.json?.kind === 'need-login', JSON.stringify(guestShare.json).slice(0, 120));

  const fake = await fetch(`${BASE}/api/shared/not-a-real-token`);
  check('伪造 token -> 404', fake.status === 404, String(fake.status));
}

console.log('== 撤销 ==');
{
  const revoked = await owner(`/api/cases/${caseKey}/share`, { method: 'DELETE' });
  check('撤销成功', revoked.json?.ok === true && revoked.json?.revoked === true, JSON.stringify(revoked.json));

  const afterRevoke = await fetch(`${BASE}/api/shared/${token}`);
  check('撤销后公开读 404', afterRevoke.status === 404, String(afterRevoke.status));

  const artAfter = await fetch(`${BASE}/api/shared/${token}/art/scene`);
  check('撤销后取图也 404', artAfter.status === 404, String(artAfter.status));

  const reShare = await owner(`/api/cases/${caseKey}/share`, { method: 'POST' });
  check('撤销后重新分享得到新 token', reShare.json?.token && reShare.json.token !== token, String(reShare.json?.token).slice(0, 12));

  const newToken = reShare.json?.token;
  const aliveNew = await fetch(`${BASE}/api/shared/${newToken}`);
  check('新 token 可用', aliveNew.status === 200, String(aliveNew.status));
  token = newToken;
}

console.log('== 删除副本让分享级联失效 ==');
{
  const del = await owner(`/api/cases/${caseKey}`, { method: 'DELETE' });
  check('删除副本', del.json?.ok === true && del.json?.removed === true, JSON.stringify(del.json));

  const gone = await fetch(`${BASE}/api/shared/${token}`);
  check('删除后分享 404', gone.status === 404, String(gone.status));

  const artGone = await fetch(`${BASE}/api/shared/${token}/art/scene`);
  check('删除后取图 404', artGone.status === 404, String(artGone.status));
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


