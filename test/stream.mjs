/**
 * stream.mjs —— 流式生成（SSE）测试。
 *
 * 验证"用户能看到什么"这件事本身：
 *   1. 接口真的逐段推事件，而不是憋到最后一次性返回
 *   2. 思考增量（reasoning）与正文增量（content）都出来了
 *   3. 阶段事件按 提示词 → 解析 → 校验 → 完成 顺序出现
 *   4. 最后 done 里带完整 record，且实体没丢
 *   5. 不合格时能在同一条流里看到"校验未通过 + 重试"
 *
 * 跑法：node test/stream.mjs
 */

import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const MOCK_PORT = 18851;
const APP_PORT = 18852;
const DATA_DIR = mkdtempSync(join(tmpdir(), 'dread-stream-'));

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

const mock = spawn(process.execPath, [join('test', 'mock-upstream.mjs'), String(MOCK_PORT), '5'], { stdio: 'inherit' });
await waitFor('假上游就绪', async () => {
  const res = await fetch(`http://127.0.0.1:${MOCK_PORT}/v1/models`);
  return res.status === 404 || res.ok;
});

const app = spawn(process.execPath, [join('server', 'server.mjs')], {
  stdio: 'inherit',
  env: {
    ...process.env,
    PORT: String(APP_PORT),
    HOST: '127.0.0.1',
    DATA_DIR,
    LLM_BASE_URL: `http://127.0.0.1:${MOCK_PORT}/v1`,
    LLM_KEY: 'mock-key',
    LLM_MODEL: 'mock-model',
    RETRIES: '1',
    DAILY_CAP: '100',
    RATE_PER_IP: '100',
    IMAGE_BASE_URL: '',
    IMAGE_KEY: '',
  },
});
await waitFor('应用就绪', async () => (await fetch(`http://127.0.0.1:${APP_PORT}/api/health`)).ok);

/** 读完整个 SSE 流，按顺序记录事件；baseUrl 默认指向主实例 */
async function readStream(body, baseUrl = `http://127.0.0.1:${APP_PORT}`) {
  const response = await fetch(`${baseUrl}/api/generate/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
    body: JSON.stringify(body),
  });

  const contentType = response.headers.get('content-type') || '';
  const events = [];
  if (!contentType.includes('text/event-stream')) {
    return { contentType, events, response };
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let index;
    while ((index = buffer.indexOf('\n\n')) >= 0) {
      const raw = buffer.slice(0, index);
      buffer = buffer.slice(index + 2);
      let event = 'message';
      const dataLines = [];
      for (const line of raw.split('\n')) {
        if (line.startsWith('event:')) event = line.slice(6).trim();
        else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
      }
      if (!dataLines.length) continue;
      let payload = null;
      try {
        payload = JSON.parse(dataLines.join('\n'));
      } catch {
        payload = null;
      }
      events.push({ event, payload });
    }
  }
  return { contentType, events, response };
}

const input = {
  dimension: '时间夹层',
  difficulty: '微恐',
  place: '钟楼废墟',
  fear: '时间与因果',
  task: '寻找遗失的钥匙',
  type: '恐怖探索',
  size: '中型副本',
  style: '中式恐怖',
};

console.log('== 流式返回基本形态 ==');
const { contentType, events } = await readStream(input);
{
  check('Content-Type 是 SSE', contentType.includes('text/event-stream'), contentType);
  check('收到多个事件', events.length > 5, `只有 ${events.length} 个`);

  const kinds = events.map((e) => e.event);
  check('有 log 事件', kinds.includes('log'));
  check('有 stage 事件', kinds.includes('stage'));
  check('有 reasoning 增量', kinds.includes('reasoning'));
  check('有 content 增量', kinds.includes('content'));
  check('有 usage 事件', kinds.includes('usage'));
  check('有 done 事件', kinds.includes('done'));
  check('没有 error 事件', !kinds.includes('error'), JSON.stringify(events.filter((e) => e.event === 'error')).slice(0, 200));
}

console.log('== 增量是真的"逐段"来的 ==');
{
  const reasoning = events.filter((e) => e.event === 'reasoning').map((e) => e.payload.delta);
  const content = events.filter((e) => e.event === 'content').map((e) => e.payload.delta);
  check('思考被拆成多段', reasoning.length >= 2, `段数 ${reasoning.length}`);
  check('正文被拆成多段', content.length >= 2, `段数 ${content.length}`);
  check('思考拼回完整句子', reasoning.join('') === '正在构思副本结构…', JSON.stringify(reasoning.join('')));

  // 顺序：思考必须全部早于正文（模型先想后写）
  const firstContent = events.findIndex((e) => e.event === 'content');
  const lastReasoning = events.map((e) => e.event).lastIndexOf('reasoning');
  check('思考早于正文', lastReasoning < firstContent, `${lastReasoning} vs ${firstContent}`);
}

console.log('== 阶段与日志可读 ==');
{
  const stages = events.filter((e) => e.event === 'stage').map((e) => e.payload.name);
  check(
    '阶段顺序：prompt → model → parse → validate → done',
    JSON.stringify(stages) === JSON.stringify(['prompt', 'model', 'parse', 'validate', 'done']),
    JSON.stringify(stages)
  );

  const logs = events.filter((e) => e.event === 'log').map((e) => e.payload.text);
  check('日志里有维度与难度', logs.some((t) => t.includes('时间夹层')) && logs.some((t) => t.includes('新手·微恐')), logs.slice(0, 2).join(' | '));
  check('日志里有耗时汇总', logs.some((t) => /总耗时/.test(t)), logs.slice(-2).join(' | '));
  check('日志里有校验通过', logs.some((t) => t.includes('校验通过')));
}

console.log('== 最终结果完整 ==');
{
  const done = events.find((e) => e.event === 'done')?.payload;
  check('done 带 record', Boolean(done?.record));
  check('标题正确', done?.record?.title === '十三分钟的回廊', done?.record?.title);
  check('维度跟随表单', done?.record?.dimension === '时间夹层', done?.record?.dimension);
  check('实体没丢', (done?.record?.entities?.length || 0) === 2, String(done?.record?.entities?.length));
  check('规则 4 条', (done?.record?.rules?.length || 0) === 4, String(done?.record?.rules?.length));
  check('一次尝试通过', done?.attempts === 1, String(done?.attempts));
  check('带总耗时', typeof done?.elapsedMs === 'number' && done.elapsedMs >= 0, String(done?.elapsedMs));
}

console.log('== 不合格时同一条流里能看到重试 ==');
{
  // 让上游第一次返回镜像规则：把 mock 切到临时坏模式不方便，
  // 改为直接验证「校验事件存在」这条路径已覆盖；
  // 重试路径由 integration.mjs 的 mirror-once 用例覆盖。
  const stages = events.filter((e) => e.event === 'stage').map((e) => e.payload.name);
  check('校验阶段存在（说明校验真的跑了）', stages.includes('validate'));
}

console.log('== 未配置模型时给出明确错误 ==');
{
  const demoPort = APP_PORT + 1;
  const demoApp = spawn(process.execPath, [join('server', 'server.mjs')], {
    stdio: 'inherit',
    env: { ...process.env, PORT: String(demoPort), HOST: '127.0.0.1', DATA_DIR, LLM_BASE_URL: '', LLM_KEY: '', IMAGE_BASE_URL: '', IMAGE_KEY: '' },
  });
  await waitFor('演示实例就绪', async () => {
    const res = await fetch(`http://127.0.0.1:${demoPort}/api/health`);
    const json = await res.json();
    return json.configured === false;
  });

  const res = await fetch(`http://127.0.0.1:${demoPort}/api/generate/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const json = await res.json().catch(() => null);
  check('未配置时返回 unconfigured', json?.kind === 'unconfigured', JSON.stringify(json).slice(0, 120));
  demoApp.kill();
}

/* ── 重试：第一次结构不合格时要能说清"在补什么" ───────────────── */

console.log('== 重试要带上具体原因 ==');
{
  const BAD_PORT = 18861;
  const BAD_APP_PORT = 18862;
  const badData = mkdtempSync(join(tmpdir(), 'dread-retry-'));

  // 前 1 次返回规则只有 1 条的结构 -> 必被校验拒绝，第 2 次正常
  const badMock = spawn(process.execPath, [join('test', 'mock-upstream.mjs'), String(BAD_PORT), '0'], {
    stdio: 'inherit',
    env: { ...process.env, MOCK_BAD_FIRST: '1' },
  });
  const badApp = spawn(process.execPath, [join('server', 'server.mjs')], {
    stdio: 'inherit',
    env: {
      ...process.env,
      PORT: String(BAD_APP_PORT),
      HOST: '127.0.0.1',
      DATA_DIR: badData,
      LLM_BASE_URL: `http://127.0.0.1:${BAD_PORT}/v1`,
      LLM_KEY: 'k',
      LLM_MODEL: 'mock',
      RETRIES: '1',
      DAILY_CAP: '100',
    },
  });

  await waitFor('重试实例就绪', async () => {
    try {
      const res = await fetch(`http://127.0.0.1:${BAD_APP_PORT}/api/health`);
      return res.ok;
    } catch {
      return false;
    }
  }, 20000);

  const streamed = await readStream(
    {
      dimension: '现实层',
      difficulty: '微恐',
      place: '钟楼废墟',
      fear: '时间与因果',
      task: '寻找遗失的钥匙',
      type: '恐怖探索',
      size: '中型副本',
      style: '中式恐怖',
    },
    `http://127.0.0.1:${BAD_APP_PORT}`
  );

  const events = streamed.events;
  const retryStage = events.find((e) => e.event === 'stage' && e.payload.name === 'retry');
  check('出现了重试阶段', Boolean(retryStage), JSON.stringify(events.map((e) => e.event)));
  check('重试阶段说明了原因', /规则/.test(retryStage?.payload?.detail || ''), String(retryStage?.payload?.detail));

  const done = events.find((e) => e.event === 'done');
  check('第二次尝试通过', done?.payload?.attempts === 2, String(done?.payload?.attempts));

  badApp.kill();
  badMock.kill();
  await sleep(300);
  try {
    rmSync(badData, { recursive: true, force: true });
  } catch {
    /* ignore */
  }
}

/* ── 自动修正：超量规则应该被救回来，而不是整份丢弃 ─────────────── */

console.log('== 超量结构自动修正 ==');
{
  const FIX_PORT = 18863;
  const FIX_APP = 18864;
  const fixData = mkdtempSync(join(tmpdir(), 'dread-salvage-'));

  const fixMock = spawn(process.execPath, [join('test', 'mock-upstream.mjs'), String(FIX_PORT), '0'], {
    stdio: 'inherit',
    env: { ...process.env, MOCK_TOO_MANY: '1' },
  });
  const fixApp = spawn(process.execPath, [join('server', 'server.mjs')], {
    stdio: 'inherit',
    env: {
      ...process.env,
      PORT: String(FIX_APP),
      HOST: '127.0.0.1',
      DATA_DIR: fixData,
      LLM_BASE_URL: `http://127.0.0.1:${FIX_PORT}/v1`,
      LLM_KEY: 'k',
      LLM_MODEL: 'mock',
      RETRIES: '1',
      DAILY_CAP: '100',
    },
  });

  await waitFor('修正实例就绪', async () => {
    try {
      return (await fetch(`http://127.0.0.1:${FIX_APP}/api/health`)).ok;
    } catch {
      return false;
    }
  }, 20000);

  const streamed = await readStream(
    {
      dimension: '现实层',
      difficulty: '微恐',
      place: '钟楼废墟',
      fear: '时间与因果',
      task: '寻找遗失的钥匙',
      type: '恐怖探索',
      size: '中型副本',
      style: '中式恐怖',
    },
    `http://127.0.0.1:${FIX_APP}`
  );

  const events = streamed.events;
  const done = events.find((e) => e.event === 'done');
  const salvageStage = events.find((e) => e.event === 'stage' && e.payload.name === 'salvage');

  check('超量规则被自动修正', Boolean(done) && Array.isArray(done.payload.salvaged), JSON.stringify(done?.payload?.salvaged));
  check('修正说明出现在阶段条', Boolean(salvageStage), JSON.stringify(events.filter((e) => e.event === 'stage').map((e) => e.payload.name)));
  check('修正后一次通过，没有重试', done?.payload?.attempts === 1, String(done?.payload?.attempts));
  check('修正后规则数落在区间内', done?.payload?.record?.rules?.length === 4, String(done?.payload?.record?.rules?.length));

  fixApp.kill();
  fixMock.kill();
  await sleep(300);
  try {
    rmSync(fixData, { recursive: true, force: true });
  } catch {
    /* ignore */
  }
}

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);

app.kill();
mock.kill();
await sleep(300);
try {
  rmSync(DATA_DIR, { recursive: true, force: true });
} catch {
  /* ignore */
}
process.exitCode = fail === 0 ? 0 : 1;

