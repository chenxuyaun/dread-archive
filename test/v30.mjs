/**
 * v30.mjs —— V3.0 动态世界推演端到端集成测试（确定性本地假模型，不依赖外网）
 *
 * 覆盖：
 *   1. GET / PUT / DELETE /api/world-state 跨周目世界记忆持久化与重置
 *   2. POST /api/play/npc-interact 神经符号 NPC 交涉（含态度增量、记忆片段、线索提示）
 */

import http from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

let pass = 0;
let fail = 0;
function check(name, cond, detail = '') {
  if (cond) {
    pass++;
    console.log(`  ✓ ${name}`);
  } else {
    fail++;
    console.log(`  ✗ ${name}${detail ? ` —— ${detail}` : ''}`);
  }
}

function readJson(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { resolve({}); }
    });
  });
}

const mockUpstream = http.createServer(async (req, res) => {
  await readJson(req);
  const content = JSON.stringify({
    reply: '值夜人压低帽檐，扫过你手里的交接单：“上一回你没看清影子的节奏，这次别在钟室里贪久。”',
    attitudeDelta: 10,
    memorySnippet: '玩家主动出示交接单示好',
    clueHint: '影子比脚步慢半拍，可借月光核对',
  });
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ choices: [{ message: { content } }] }));
});

await new Promise((r) => mockUpstream.listen(0, '127.0.0.1', r));
const mockPort = mockUpstream.address().port;

const dataDir = mkdtempSync(join(tmpdir(), 'dread-v30-'));
const appPort = 18946;
const baseUrl = `http://127.0.0.1:${appPort}`;

const srv = spawn(process.execPath, ['server/server.mjs'], {
  cwd: process.cwd(),
  env: {
    ...process.env,
    PORT: String(appPort),
    HOST: '127.0.0.1',
    DATA_DIR: dataDir,
    LLM_BASE_URL: `http://127.0.0.1:${mockPort}/v1`,
    LLM_KEY: 'test-key-v30',
    LLM_MODEL: 'mock-v30',
    IMAGE_ENABLED: 'false',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});

async function waitReady() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`${baseUrl}/api/health`);
      if (r.ok) return;
    } catch { /* wait */ }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('server did not start');
}

try {
  await waitReady();
  const reg = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: baseUrl },
    body: JSON.stringify({ username: 'v30player', password: 'password123' }),
  });
  const cookie = reg.headers.get('set-cookie')?.split(';')[0] || '';
  const headers = { 'Content-Type': 'application/json', Origin: baseUrl, Cookie: cookie };

  console.log('== 1. 跨周目世界记忆持久化（GET / PUT / DELETE）==');
  const initState = await fetch(`${baseUrl}/api/world-state?scope=CASE-001`, { headers }).then((r) => r.json());
  check('首次读取返回 null', initState.ok && initState.state === null);

  const putRes = await fetch(`${baseUrl}/api/world-state`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      scope: 'CASE-001',
      state: {
        runCount: 2,
        factionStanding: 24,
        npcs: { 值夜人: { affinity: 18, attitude: '友善', memories: ['上一周目守住了规矩'], interactions: 1 } },
      },
    }),
  }).then((r) => r.json());
  check('PUT 保存跨周目世界状态成功', putRes.ok === true);

  const readBack = await fetch(`${baseUrl}/api/world-state?scope=CASE-001`, { headers }).then((r) => r.json());
  check('GET 读回跨周目周目数、势力好感与 NPC 记忆', readBack.ok && readBack.state?.runCount === 2 && readBack.state?.npcs?.['值夜人']?.affinity === 18);

  const delRes = await fetch(`${baseUrl}/api/world-state?scope=CASE-001`, { method: 'DELETE', headers }).then((r) => r.json());
  const afterDel = await fetch(`${baseUrl}/api/world-state?scope=CASE-001`, { headers }).then((r) => r.json());
  check('DELETE 重置周目记忆后读回为空', delRes.ok && afterDel.state === null);

  console.log('== 2. NPC 神经符号实时交涉（POST /api/play/npc-interact）==');
  const npcRes = await fetch(`${baseUrl}/api/play/npc-interact`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      record: { title: '十三分回廊', genre: 'horror', place: '钟楼废墟', mechanism: '每十三分钟重置走廊' },
      npcState: { name: '值夜人', role: '旧制服守夜人', tell: '影子慢半拍', attitude: '友善', affinity: 18, memories: ['上一周目守住了规矩'] },
      worldClock: { phaseLabel: '第一阶段', phaseTitle: '异常初现', tension: 25 },
      faction: { name: '场域秩序', label: '友善', standing: 24 },
      message: '我把交接单递给你看，希望能按规矩合作。',
    }),
  }).then((r) => r.json());
  check('NPC 交涉返回 ai 模式、角色回应、态度增量与记忆摘要', npcRes.ok && npcRes.mode === 'ai' && npcRes.reply.includes('值夜人') && npcRes.attitudeDelta === 10 && Boolean(npcRes.clueHint), JSON.stringify(npcRes));
} finally {
  srv.kill('SIGTERM');
  await new Promise((r) => srv.once('exit', r));
  mockUpstream.close();
  try { rmSync(dataDir, { recursive: true, force: true }); } catch { /* ignore */ }
}

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
