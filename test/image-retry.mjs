/**
 * image-retry.mjs —— 生图失败重试。
 *
 * 实测背景：上游偶发卡住 180 秒后超时（紧接着同一通道 31 秒就正常）。
 * 用户那边只看到"这张图没画出来"，其实重试一次就好。
 *
 * 这个用例让假上游第一次返回 500、第二次返回图，验证服务端会自己重试。
 *
 * 跑法：node test/image-retry.mjs
 */

import http from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const PNG = readFileSync(join(HERE, 'fixtures', 'mock.png')).toString('base64');

const MOCK_PORT = 18861;
const APP_PORT = 18862;
const DATA_DIR = mkdtempSync(join(tmpdir(), 'dread-imgretry-'));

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

// 第一次 500，之后正常；第 3 次（并发去重测试）延迟 250ms 以便两个并发请求同时在途
let calls = 0;
const mock = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    calls += 1;
    const callNo = calls;
    if (callNo === 1) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end('{"error":"transient"}');
      return;
    }
    const finish = () => {
      const payload = JSON.stringify({ data: [{ b64_json: PNG }] });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(payload);
    };
    if (callNo >= 3) {
      setTimeout(finish, 250);
    } else {
      finish();
    }
  });
});
await new Promise((resolve) => mock.listen(MOCK_PORT, '127.0.0.1', resolve));

const app = spawn(process.execPath, [join('server', 'server.mjs')], {
  stdio: 'inherit',
  env: {
    ...process.env,
    PORT: String(APP_PORT),
    HOST: '127.0.0.1',
    DATA_DIR,
    LLM_BASE_URL: '',
    LLM_KEY: '',
    IMAGE_BASE_URL: `http://127.0.0.1:${MOCK_PORT}`,
    IMAGE_KEY: 'k',
    IMAGE_MODEL: 'mock',
    IMAGE_RETRIES: '1',
    IMAGE_DAILY_CAP: '50',
    IMAGE_RATE_PER_IP: '50',
    DAILY_CAP: '100',
    RATE_PER_IP: '100',
  },
});
await waitFor('应用就绪', async () => (await fetch(`http://127.0.0.1:${APP_PORT}/api/health`)).ok);

// 极简带 cookie 的客户端
function client() {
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

const record = {
  title: '重试测试副本',
  intro: '用于验证生图失败重试',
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

console.log('== 生图第一次失败，服务端自动重试 ==');
const request = client();
{
  const created = await request('/api/cases', { method: 'POST', body: { record } });
  const caseKey = created.json?.caseKey;
  check('游客能保存副本（用于配图）', Boolean(caseKey), JSON.stringify(created.json).slice(0, 100));

  const result = await request('/api/illustrate', { method: 'POST', body: { caseKey, target: 'scene' } });
  check('上游首次 500 后仍然画出来了', result.json?.ok === true, JSON.stringify(result.json).slice(0, 160));
  check('确实调用了两次上游', calls === 2, `实际 ${calls} 次`);

  const images = await request(`/api/cases/${caseKey}/images`);
  const scene = (images.json?.images || []).find((i) => i.target === 'scene');
  check('库里记为 ready', scene?.status === 'ready', JSON.stringify(scene).slice(0, 120));

  console.log('\n== 同副本同目标并发请求去重（singleflight） ==');
  const beforeCalls = calls;
  const [r1, r2] = await Promise.all([
    request('/api/illustrate', { method: 'POST', body: { caseKey, target: 'entity-0' } }),
    request('/api/illustrate', { method: 'POST', body: { caseKey, target: 'entity-0' } }),
  ]);
  check('并发两次请求都拿到成功结果', r1.json?.ok === true && r2.json?.ok === true, JSON.stringify({ r1: r1.json, r2: r2.json }).slice(0, 180));
  check('上游只被实际调用一次', calls - beforeCalls === 1, `实际新增 ${calls - beforeCalls} 次`);
  check('其中一个响应标记 coalesced', Boolean(r1.json?.coalesced || r2.json?.coalesced));

  console.log('\n== 服务端后台配图队列（POST /api/cases/:key/illustrate） ==');
  const created2 = await request('/api/cases', { method: 'POST', body: { record } });
  const caseKey2 = created2.json?.caseKey;
  const beforeBatchCalls = calls;
  const [b1, b2] = await Promise.all([
    request(`/api/cases/${caseKey2}/illustrate`, { method: 'POST', body: { force: false } }),
    request(`/api/cases/${caseKey2}/illustrate`, { method: 'POST', body: { force: false } }),
  ]);
  check('批量入队返回 202', b1.status === 202 && b1.json?.ok === true, JSON.stringify(b1.json).slice(0, 160));
  check('入队列表含 scene 与 entity-0', Array.isArray(b1.json?.queued) && b1.json.queued.includes('scene') && b1.json.queued.includes('entity-0'));
  const readyAll = await waitFor('后台队列画完两张图', async () => {
    const res = await request(`/api/cases/${caseKey2}/images`);
    const imgs = res.json?.images || [];
    const ready = imgs.filter((i) => i.status === 'ready');
    return ready.length >= 2 ? ready : null;
  });
  check('后台队列将两张图都画到 ready', readyAll.length === 2);
  check('重复提交批量入队不会重复调用上游', calls - beforeBatchCalls === 2, `实际调用 ${calls - beforeBatchCalls} 次`);
}

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);

app.kill();
mock.close();
await sleep(300);
try {
  rmSync(DATA_DIR, { recursive: true, force: true });
} catch {
  /* ignore */
}
process.exitCode = fail === 0 ? 0 : 1;
