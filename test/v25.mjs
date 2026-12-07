/**
 * v25.mjs —— V2.5 端到端集成测试（确定性本地假模型，不依赖外网）
 *
 * 覆盖：
 *   1. PATCH /api/cases/:key 持久化 V2 节点图编辑（locations / timeline / clues）
 *   2. POST /api/cases/:key/regenerate-section 局部重生成 rules 与 structure 并自动校验落盘
 *   3. POST /api/cases/:key/ai-review & /api/cases/preview/ai-review 独立 AI 审查 Agent 返回 5 维评测 + 本地模拟通关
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

// 1. 启动一个本地假模型，根据 system prompt 返回对应的 JSON
const mockUpstream = http.createServer(async (req, res) => {
  const body = await readJson(req);
  const sys = body?.messages?.[0]?.content || '';
  let content = '{}';
  if (sys.includes('Reviewer Agent')) {
    content = JSON.stringify({
      overallScore: 86,
      verdict: '机制与时间循环扣合紧密，但部分线索仍偏直接。',
      dimensions: [
        { name: '规则合理性', score: 88, comment: '规则无自相矛盾且可验证' },
        { name: '线索完整性', score: 84, comment: '鞋印与值班簿可互相印证' },
        { name: '难度公平性', score: 85, comment: '代价明确，无随机秒杀' },
        { name: '创意独特性', score: 82, comment: '月光楼梯参照物设计有辨识度' },
        { name: '沉浸体验', score: 90, comment: '节奏克制，细节具体' },
      ],
      strengths: ['月光楼梯作为唯一不重置参照物极具巧思'],
      weaknesses: ['第二条选择与刻字者的关联还可以更深'],
      rewriteSuggestions: ['在刻字者破绽中补充与黄铜钥匙的呼应'],
    });
  } else if (sys.includes('核心入场规则')) {
    content = JSON.stringify({
      rules: [
        '第一声钟响前先核对门厅值班簿上的真实日期。',
        '上下楼只走窗边能照进月光的那一侧台阶。',
        '若发现与自己鞋码相同的湿鞋印，先登记位置再前行。',
        '不要在钟室里停留超过一个完整的十三分钟周期。',
      ],
    });
  } else if (sys.includes('V2 地图、时间线与线索链')) {
    content = JSON.stringify({
      locations: [
        { id: 'loc-1', name: '钟楼门厅', access: '初始抵达', links: ['月光楼梯'], note: '桌上有空白交接单与值班簿' },
        { id: 'loc-2', name: '月光楼梯', access: '仅限月光覆盖段', links: ['钟室'], note: '唯一不受十三分钟重置影响的参照' },
        { id: 'loc-3', name: '顶层钟室', access: '需携带真实日期记录', links: [], note: '老钟匠留下的报时机关所在' },
      ],
      timeline: [
        { phase: '初始阶段', title: '踏入门厅', event: '发现所有钟停在不同时刻' },
        { phase: '最终阶段', title: '准点离场', event: '在第二次钟响前完成交接' },
      ],
      clues: [
        { step: '01', source: '值班簿', find: '日期与外界不同', leadsTo: '确认钟楼在十三分钟循环' },
      ],
    });
  }
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ choices: [{ message: { content } }] }));
});

await new Promise((r) => mockUpstream.listen(0, '127.0.0.1', r));
const mockPort = mockUpstream.address().port;

const dataDir = mkdtempSync(join(tmpdir(), 'dread-v25-'));
const appPort = 18945;
const baseUrl = `http://127.0.0.1:${appPort}`;

const srv = spawn(process.execPath, ['server/server.mjs'], {
  cwd: process.cwd(),
  env: {
    ...process.env,
    PORT: String(appPort),
    HOST: '127.0.0.1',
    DATA_DIR: dataDir,
    LLM_BASE_URL: `http://127.0.0.1:${mockPort}/v1`,
    LLM_KEY: 'test-key-v25',
    LLM_MODEL: 'mock-v25',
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
    body: JSON.stringify({ username: 'v25creator', password: 'password123' }),
  });
  const cookie = reg.headers.get('set-cookie')?.split(';')[0] || '';
  const headers = { 'Content-Type': 'application/json', Origin: baseUrl, Cookie: cookie };

  const sampleRecord = {
    id: 'CASE-250',
    genre: 'horror',
    title: '十三分回廊',
    intro: '你在午夜被派去钟楼核对值班簿。楼里没有别人，但每一层的钟都停在不同的时刻，台阶上留着还没干的鞋印——鞋码和你一样。你手里只有一支笔和一张空白交接单。',
    place: '钟楼废墟',
    dimension: '现实层',
    difficultyId: 'mild',
    difficulty: '微恐',
    task: '在第一声钟响前把交接单填完并送回门厅',
    fear: '时间与因果',
    type: '恐怖探索',
    size: '中型副本',
    style: '中式恐怖',
    mechanism: '钟楼每十三分钟把走廊恢复成刚进门时的样子，包括你放下的东西和走过的痕迹。只有窗边有月光的楼梯不会重置，因此它也是唯一能用来判断自己走了多久的参照。',
    rules: [
      '第一次钟响时先翻看值班簿，上面写的日期才是今天的真实日期。',
      '沿着窗边有月光的楼梯往下走，不要走中间那段。',
      '若在台阶上看到与自己相同的鞋印，先在交接单上记下它的位置再继续。',
      '不要在钟室里停留超过一个完整的十三分钟周期。',
    ],
    truth: '报时机关是老钟匠留下的，他每天靠它确认晚归的人有没有安全离开。十三分钟的重置并不是困住人，而是把走错的路退回上一步。',
    entities: [
      { name: '值夜人', form: '穿旧制服，帽檐压得很低看不清脸，只在整点出现', behavior: '沿环形楼梯巡视，遇人即停', tell: '影子比身体慢半拍' },
    ],
    keyChoices: [
      { choice: '先核对值班簿，还是先去钟室', consequence: '核对会拿到真实日期，钟室则让你多循环一轮。' },
      { choice: '带走黄铜钥匙，还是留在原处', consequence: '带走能多开一次门；留下则报时机关此后不再为你响。' },
    ],
    reward: '一把黄铜钥匙',
    cost: '离开后你会忘掉这段回廊里的十三分钟。',
    endings: [
      { title: '准点离场', condition: '照做规矩并看清线索后离开', text: '你推开门，街上的路灯刚好亮起。' },
      { title: '多出来的一轮', condition: '冒进在钟室里停留超过周期', text: '旋律第三次响起时，你又站在门厅。' },
    ],
  };

  const created = await fetch(`${baseUrl}/api/cases`, { method: 'POST', headers, body: JSON.stringify({ record: sampleRecord }) }).then((r) => r.json());
  const caseKey = created.caseKey;
  check('创建测试副本成功', Boolean(created.ok && caseKey));

  console.log('== 1. PATCH 持久化 V2 节点图结构 ==');
  const patchRes = await fetch(`${baseUrl}/api/cases/${caseKey}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({
      locations: [{ id: 'loc-a', name: '门厅', access: '初始', links: ['钟室'], note: '值班簿' }],
      timeline: [{ phase: '初始', title: '入场', event: '翻看值班簿' }],
      clues: [{ step: '01', source: '值班簿', find: '日期异常', leadsTo: '推断循环' }],
    }),
  }).then((r) => r.json());
  check('PATCH 接受并保存 locations/timeline/clues', patchRes.ok && patchRes.record?.locations?.[0]?.name === '门厅' && patchRes.record?.clues?.length === 1);

  console.log('== 2. 单模块 AI 局部重生成 ==');
  const regenRules = await fetch(`${baseUrl}/api/cases/${caseKey}/regenerate-section`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ section: 'rules', instruction: '保持 4 条并突出月光楼梯' }),
  }).then((r) => r.json());
  check('局部重生成 rules 成功并附带联动审查报告', regenRules.ok && regenRules.record?.rules?.[0]?.includes('第一声钟响前') && typeof regenRules.audit?.score === 'number', JSON.stringify(regenRules));

  const regenStruct = await fetch(`${baseUrl}/api/cases/${caseKey}/regenerate-section`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ section: 'structure' }),
  }).then((r) => r.json());
  check('局部重生成 structure 更新 3 个地点节点', regenStruct.ok && regenStruct.record?.locations?.length === 3 && regenStruct.record.locations[1].name === '月光楼梯');

  console.log('== 3. 独立 AI 审查 Agent ==');
  const aiRev = await fetch(`${baseUrl}/api/cases/${caseKey}/ai-review`, {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  }).then((r) => r.json());
  check('AI 审查返回 ai 模式、5 维评分、漏洞与建议', aiRev.ok && aiRev.mode === 'ai' && aiRev.aiReview?.overallScore === 86 && aiRev.aiReview?.dimensions?.length === 5 && aiRev.audit?.simulations?.length === 4, JSON.stringify(aiRev));

  const previewRev = await fetch(`${baseUrl}/api/cases/preview/ai-review`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ record: sampleRecord }),
  }).then((r) => r.json());
  check('未保存样例 preview 也可调用 AI 审查 Agent', previewRev.ok && previewRev.aiReview?.overallScore === 86);
} finally {
  srv.kill('SIGTERM');
  await new Promise((r) => srv.once('exit', r));
  mockUpstream.close();
  try { rmSync(dataDir, { recursive: true, force: true }); } catch { /* ignore Windows temp lock */ }
}

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
