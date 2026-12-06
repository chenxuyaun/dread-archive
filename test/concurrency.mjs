/**
 * concurrency.mjs —— 并发写的正确性。
 *
 * 两件事只在"同时来"的时候才错：
 *   1. 每日额度：多个请求同时到达，会不会超额放行？
 *   2. 并发写入：多个请求同时建副本，会不会丢数据或报 database is locked？
 *
 * 跑法：node test/concurrency.mjs
 */

import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const APP_PORT = 18911;
const MOCK_PORT = 18912;
const DATA_DIR = mkdtempSync(join(tmpdir(), 'dread-conc-'));
const BASE = `http://127.0.0.1:${APP_PORT}`;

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

async function waitFor(label, fn, timeoutMs = 20000) {
  const started = Date.now();
  for (;;) {
    try {
      if (await fn()) return true;
    } catch {
      /* 继续等 */
    }
    if (Date.now() - started > timeoutMs) throw new Error(`等待超时：${label}`);
    await sleep(200);
  }
}

const children = [];
const mock = spawn(process.execPath, [join('test', 'mock-upstream.mjs'), String(MOCK_PORT), '0'], { stdio: 'ignore' });
children.push(mock);
const app = spawn(process.execPath, [join('server', 'server.mjs')], {
  stdio: 'ignore',
  env: {
    ...process.env,
    PORT: String(APP_PORT),
    HOST: '127.0.0.1',
    DATA_DIR,
    LLM_BASE_URL: `http://127.0.0.1:${MOCK_PORT}/v1`,
    LLM_KEY: 'k',
    LLM_MODEL: 'mock',
    RETRIES: '0',
    DAILY_CAP: '3',
  },
});
children.push(app);

function cleanup() {
  for (const child of children) {
    try {
      child.kill();
    } catch {
      /* ignore */
    }
  }
  try {
    rmSync(DATA_DIR, { recursive: true, force: true });
  } catch {
    /* ignore */
  }
}

try {
  await waitFor('应用就绪', async () => (await fetch(`${BASE}/api/health`)).ok);
  console.log('== 每日额度在并发下不能超发 ==');
  {
    const body = {
      dimension: '现实层',
      difficulty: '微恐',
      place: '钟楼废墟',
      fear: '时间与因果',
      task: '寻找遗失的钥匙',
      type: '恐怖探索',
      size: '中型副本',
      style: '中式恐怖',
    };

    // 同时发 10 个生成请求，额度只有 3
    const responses = await Promise.all(
      Array.from({ length: 10 }, () =>
        fetch(`${BASE}/api/generate`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
          .then((r) => r.json())
          .catch((err) => ({ ok: false, kind: 'network', message: String(err) }))
      )
    );

    const okCount = responses.filter((r) => r.ok === true).length;
    const quotaCount = responses.filter((r) => r.kind === 'quota').length;
    const other = responses.filter((r) => !r.ok && r.kind !== 'quota');

    check('放行数量等于额度', okCount === 3, `ok=${okCount}`);
    check('其余都是额度不足', quotaCount === 7, `quota=${quotaCount}`);
    check('没有其它异常', other.length === 0, JSON.stringify(other.slice(0, 2)));

    const health = await (await fetch(`${BASE}/api/health`)).json();
    check('用量记录正好是 3', health.dailyUsed === 3, String(health.dailyUsed));
  }

  console.log('== 并发建副本不能丢也不能撞 key ==');
  {
    let cookie = '';
    const reg = await fetch(`${BASE}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'conc' + (Date.now() % 100000), password: 'conc-pass-123' }),
    });
    const set = reg.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];

    const record = {
      title: '并发副本',
      intro: 'x'.repeat(80),
      place: '钟楼废墟',
      dimension: '现实层',
      difficulty: '微恐',
      fear: '时间与因果',
      task: '寻找遗失的钥匙',
      mechanism: 'm'.repeat(50),
      truth: 'y'.repeat(40),
      rules: ['a', 'b', 'c'],
      entities: [{ name: 'e', form: 'f' }],
      keyChoices: [
        { choice: 'a', consequence: 'b' },
        { choice: 'c', consequence: 'd' },
      ],
      endings: [
        { title: '好', condition: 'c', text: 'x' },
        { title: '坏', condition: 'c', text: 'y' },
      ],
      reward: 'r',
      cost: 'c',
      type: '恐怖探索',
      size: '中型副本',
      style: '中式恐怖',
      id: 'CASE-1',
    };

    const results = await Promise.all(
      Array.from({ length: 12 }, (_, i) =>
        fetch(`${BASE}/api/cases`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: cookie },
          body: JSON.stringify({ record: { ...record, title: `并发副本 ${i}` } }),
        })
          .then((r) => r.json())
          .catch((err) => ({ ok: false, message: String(err) }))
      )
    );

    const keys = results.filter((r) => r.ok).map((r) => r.caseKey);
    check('12 个全部建成', keys.length === 12, `成功 ${keys.length}`);
    check('key 互不重复', new Set(keys).size === keys.length, `去重后 ${new Set(keys).size}`);

    const listed = await (
      await fetch(`${BASE}/api/cases`, { headers: { Cookie: cookie } })
    ).json();
    check('列表里也是 12 份', (listed.cases || []).length === 12, String((listed.cases || []).length));
  }
} finally {
  cleanup();
}

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
process.exitCode = fail === 0 ? 0 : 1;
