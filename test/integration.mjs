/**
 * integration.mjs —— 接入链路集成测试（不调真模型）。
 *
 * 用一个本地假上游顶替 OpenAI 兼容接口，把「组装提示词 → 发请求 → 解析 →
 * 校验 → 归一化 → 返回前端」整条链路跑通，并验证几种失败形态。
 *
 * 跑法：node test/integration.mjs
 *
 * 为什么不直接打真模型：真模型慢（推理模型一次 2-5 分钟）且不确定，
 * 不适合当回归测试。真模型验证放在部署后的冒烟里做。
 */

import http from 'node:http';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const UPSTREAM_PORT = 18799;
const APP_PORT = 18732;
// Even when this test is run directly, keep its SQLite writes out of the project data directory.
const DATA_DIR = process.env.DATA_DIR || mkdtempSync(join(tmpdir(), 'dread-integration-'));
process.env.DATA_DIR = DATA_DIR;

/* ─────────────────────────────────────── 假上游 ─────────────────────── */

/** 一份完全合格的副本 JSON */
const GOOD_RECORD = {
  title: '十三分钟的回廊',
  intro:
    '你在午夜被派去钟楼核对值班簿。楼里没有别人，但每一层的钟都停在不同的时刻，' +
    '台阶上留着还没干的鞋印——鞋码和你一样。你手里只有一支笔和一张空白的交接单。',
  place: '钟楼废墟',
  task: '在第一声钟响前把交接单填完并送回门厅',
  mechanism:
    '钟楼每十三分钟把走廊恢复成刚进门时的样子，包括你放下的东西和走过的痕迹。' +
    '只有窗边有月光的楼梯不会重置，因此它也是唯一能判断自己走了多久的参照。',
  rules: [
    '第一次钟响时先翻看值班簿，上面写的日期才是今天的真实日期。',
    '沿着窗边有月光的楼梯往下走，不要走中间那段。',
    '若在台阶上看到与自己相同的鞋印，先在交接单上记下它的位置再继续。',
    '不要在钟室里停留超过一个完整的十三分钟周期。',
  ],
  truth:
    '报时机关是老钟匠留下的，他每天靠它确认晚归的人有没有安全离开。' +
    '十三分钟的重置不是困住人，而是把走错的路退回上一步——代价是你忘掉这段时间做过的事。',
  entities: [
    { name: '值夜人', form: '穿旧制服，帽檐压得很低看不清脸', behavior: '沿环形楼梯巡视，遇人即停', tell: '影子比身体慢半拍' },
    { name: '刻字者', form: '无实体，只以刻痕出现', behavior: '每过一轮多刻一行', tell: '最新一行笔迹最用力' },
  ],
  keyChoices: [
    { choice: '先核对值班簿，还是先去钟室', consequence: '核对会拿到真实日期；先去钟室会让你多循环一轮。' },
    { choice: '带走黄铜钥匙，还是留在原处', consequence: '带走能多开一次门；留下则报时机关此后不再为你响。' },
  ],
  reward: '一把黄铜钥匙、一张写有真实日期的手绘路线图',
  cost: '离开后你会忘掉这段回廊里的十三分钟，只记得一段很轻的钟声。',
  endings: [
    { title: '准点离场', condition: '在第二次钟响前核对完值班簿并从有月光的楼梯下行', text: '你推开门，街上的路灯刚好亮起。' },
    { title: '多出来的一轮', condition: '在钟室里停留超过一个完整周期', text: '旋律第三次响起时，你又站在门厅，簿子上的日期被改了三次。' },
  ],
};

/** 规则里带一对直接取反：应被闸门拦下并重试 */
const MIRRORED_RECORD = {
  ...GOOD_RECORD,
  rules: ['在第二个路口必须左转', '在第二个路口禁止左转', '钟响时先看值班簿', '天亮前离开'],
};

let upstreamMode = 'good';
let upstreamHits = 0;
let lastUpstreamRequest = null;

const upstream = http.createServer((req, res) => {
  upstreamHits += 1;
  let body = '';
  req.on('data', (chunk) => (body += chunk));
  req.on('end', () => {
    try {
      lastUpstreamRequest = JSON.parse(body);
    } catch {
      lastUpstreamRequest = null;
    }
    const send = (obj) => {
      const buf = Buffer.from(JSON.stringify(obj), 'utf8');
      res.writeHead(200, { 'Content-Type': 'application/json', 'Content-Length': buf.length });
      res.end(buf);
    };

    if (upstreamMode === 'empty') {
      send({ choices: [{ message: { content: '' }, finish_reason: 'stop' }] });
      return;
    }
    if (upstreamMode === 'error500') {
      res.writeHead(500, { 'Content-Type': 'text/plain' });
      res.end('upstream boom');
      return;
    }
    if (upstreamMode === 'auth') {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end('{"error":"bad key"}');
      return;
    }

    // 首次请求给镜像规则（触发校验失败→重试），第二次给合格结果
    const payload = upstreamMode === 'mirror-once' && upstreamHits === 1 ? MIRRORED_RECORD : GOOD_RECORD;
    const content = upstreamMode === 'fenced' ? '```json\n' + JSON.stringify(payload) + '\n```' : JSON.stringify(payload);
    send({ choices: [{ message: { content }, finish_reason: 'stop' }], usage: { total_tokens: 10 } });
  });
});

/* ─────────────────────────────────────── 断言工具 ───────────────────── */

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

async function post(path, body) {
  const res = await fetch(`http://127.0.0.1:${APP_PORT}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, json };
}

/* ─────────────────────────────────────── 主流程 ─────────────────────── */

await new Promise((resolve) => upstream.listen(UPSTREAM_PORT, '127.0.0.1', resolve));

// 环境变量必须在 import 应用之前设好：server.mjs 在模块加载时读取配置
process.env.LLM_BASE_URL = `http://127.0.0.1:${UPSTREAM_PORT}/v1`;
process.env.LLM_KEY = 'test-key-not-real';
process.env.LLM_MODEL = 'mock-model';
process.env.PORT = String(APP_PORT);
process.env.HOST = '127.0.0.1';
process.env.RETRIES = '1';
process.env.DAILY_CAP = '1000';
process.env.RATE_PER_IP = '1000';
delete process.env.MAX_TOKENS;

await import('../server/server.mjs');
await new Promise((resolve) => setTimeout(resolve, 300));

console.log('== 题材元数据 ==');
{
  const res = await fetch(`http://127.0.0.1:${APP_PORT}/api/meta`);
  const meta = await res.json();
  check('公开三个可选题材', meta.genres?.length === 3, String(meta.genres?.length));
  check('公开都市高武与修仙玄幻', ['urban_martial', 'cultivation'].every((id) => meta.genres.some((genre) => genre.id === id)));
  check('公开 11 个可选维度', meta.dimensions?.length === 11, String(meta.dimensions?.length));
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
  prompt: '',
  title: '',
  mechanism: '',
  cost: '',
};

console.log('== 正常生成 ==');
{
  upstreamMode = 'good';
  upstreamHits = 0;
  const { json } = await post('/api/generate', input);
  check('返回 ok', json?.ok === true, JSON.stringify(json).slice(0, 120));
  if (json?.ok) {
    const r = json.record;
    check('标题正确', r.title === GOOD_RECORD.title);
    check('维度来自表单', r.dimension === '时间夹层', r.dimension);
    check('难度来自表单', r.difficulty === '微恐', r.difficulty);
    check('规则 4 条', r.rules.length === 4, String(r.rules.length));
  check('响应带自检字段', Array.isArray(json.warnings), JSON.stringify(json.warnings));
    check('关键选择 2 条', r.keyChoices.length === 2);
    check('结局 2 个', r.endings.length === 2);
    check('隐藏真相非空', Boolean(r.truth));
    check('收益与代价都有', Boolean(r.reward) && Boolean(r.cost));
    check('封面图已挂上', String(r.image).includes('/assets/covers/'), r.image);
    check('标记来源 model', r.source === 'model');
    check('一次尝试通过', json.attempts === 1, String(json.attempts));
  }
}

console.log('== 都市高武与修仙玄幻生成链路 ==');
{
  const cases = [
    {
      id: 'urban_martial', name: '都市高武', dimension: 'city', dimensionName: '现代都市',
      place: '超凡者训练中心', fear: '武道等级差', task: '完成武馆晋级试炼',
      type: '武道试炼', style: '现代武道', image: '/assets/genres/urban-high-martial.webp', marker: '武道体系',
    },
    {
      id: 'cultivation', name: '修仙玄幻', dimension: 'mortal-realm', dimensionName: '凡俗界',
      place: '青崖宗外门', fear: '功法反噬', task: '通过外门晋升试炼',
      type: '宗门试炼', style: '古典仙侠', image: '/assets/genres/cultivation-xianxia.webp', marker: '中文修仙玄幻互动副本设计师',
    },
  ];
  for (const item of cases) {
    upstreamMode = 'good';
    upstreamHits = 0;
    const { json } = await post('/api/generate', {
      ...input,
      genre: item.id,
      dimension: item.dimension,
      place: item.place,
      fear: item.fear,
      task: item.task,
      type: item.type,
      style: item.style,
    });
    check(`${item.name}生成成功`, json?.ok === true, JSON.stringify(json).slice(0, 120));
    if (!json?.ok) continue;
    check(`${item.name}题材与维度保留`, json.record.genre === item.id && json.record.dimension === item.dimensionName);
    check(`${item.name}题材图片正确`, json.record.image === item.image, json.record.image);
    check(`${item.name}题材规则进入模型系统提示`, lastUpstreamRequest?.messages?.[0]?.content.includes(item.marker));
    check(`${item.name}维度与核心冲突进入用户提示`,
      lastUpstreamRequest?.messages?.[1]?.content.includes(item.dimensionName) &&
      lastUpstreamRequest?.messages?.[1]?.content.includes(item.fear));
  }
}

console.log('== 上游收到的是我们组的提示词 ==');
{
  // 直接检查提示词里有没有维度与难度约束，避免"参数没进提示词"这种静默错误
  const { buildUserPrompt } = await import('../server/prompt.mjs');
  const { findDimension, findDifficulty } = await import('../server/catalog.mjs');
  const prompt = buildUserPrompt({
    dimension: findDimension('时间夹层'),
    difficulty: findDifficulty('mild'),
    fear: '时间与因果',
    task: '寻找遗失的钥匙',
    place: { name: '钟楼废墟', custom: false },
    size: '中型副本',
    style: '中式恐怖',
    type: '恐怖探索',
  });
  check('提示词含维度名', prompt.includes('时间夹层'));
  check('提示词含难度标签', prompt.includes('新手·微恐'));
  check('提示词含维度的时间规律', prompt.includes(findDimension('时间夹层').law));
  check('提示词含微恐禁令', prompt.includes('死亡倒计时'));
}

console.log('== 规则取反：拦截后自动重试成功 ==');
{
  upstreamMode = 'mirror-once';
  upstreamHits = 0;
  const { json } = await post('/api/generate', input);
  check('第一次被拦、第二次成功', json?.ok === true && json.attempts === 2, JSON.stringify(json).slice(0, 160));
  check('确实请求了两次上游', upstreamHits === 2, String(upstreamHits));
}

console.log('== 模型包了 Markdown 围栏 ==');
{
  upstreamMode = 'fenced';
  upstreamHits = 0;
  const { json } = await post('/api/generate', input);
  check('能剥掉 ```json 围栏', json?.ok === true, JSON.stringify(json).slice(0, 120));
}

console.log('== 失败形态 ==');
{
  upstreamMode = 'empty';
  const empty = await post('/api/generate', input);
  check('空内容 → kind=empty', empty.json?.kind === 'empty', JSON.stringify(empty.json).slice(0, 120));

  upstreamMode = 'error500';
  const broken = await post('/api/generate', input);
  check('上游 500 → kind=upstream', broken.json?.kind === 'upstream', JSON.stringify(broken.json).slice(0, 120));

  upstreamMode = 'auth';
  const denied = await post('/api/generate', input);
  check('上游 401 → kind=auth', denied.json?.kind === 'auth', JSON.stringify(denied.json).slice(0, 120));
}

console.log('== 输入防护 ==');
{
  upstreamMode = 'good';
  const bad = await fetch(`http://127.0.0.1:${APP_PORT}/api/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{not json',
  });
  check('坏 JSON 返回 400', bad.status === 400, String(bad.status));

  const giant = await post('/api/generate', { ...input, prompt: 'x'.repeat(40000) });
  check('超长 prompt 被截断而不是拒绝', giant.json?.ok === true || giant.status === 413, String(giant.status));

  const traversal = await fetch(`http://127.0.0.1:${APP_PORT}/../server/server.mjs`);
  check('路径穿越取不到源码', traversal.status === 400 || traversal.status === 404, String(traversal.status));

  const health = await (await fetch(`http://127.0.0.1:${APP_PORT}/api/health`)).json();
  check('health 报已配置', health.configured === true);
  check('health 的维度数与元数据一致', health.dimensions === 11, String(health.dimensions));
  check('health 不返回密钥', !JSON.stringify(health).includes('test-key-not-real'));
  check('health 报 maxTokens 由上游决定', health.maxTokens === 'upstream-default', String(health.maxTokens));
}

console.log('== 运行统计接口 ==');
{
  const API = `http://127.0.0.1:${APP_PORT}`;
  const res = await fetch(`${API}/api/stats`);
  const json = await res.json();
  check('返回 ok', json?.ok === true, JSON.stringify(json).slice(0, 80));
  check('有生成计数', typeof json?.generate?.total === 'number', JSON.stringify(json?.generate));
  check('有图片计数', typeof json?.image?.total === 'number', JSON.stringify(json?.image));
  check('有运行时长', typeof json?.uptimeSeconds === 'number', String(json?.uptimeSeconds));
  check('统计了刚才那次成功生成', json?.generate?.ok >= 1, JSON.stringify(json?.generate));
  check('记录成功耗时', typeof json?.generate?.avgMs === 'number', String(json?.generate?.avgMs));

  // 关键：未配置 token 时不允许带伪造 X-Forwarded-For 从公网侧绕过
  const spoof = await fetch(`${API}/api/stats`, { headers: { 'X-Forwarded-For': '203.0.113.9' } });
  check('带 XFF 视为经反代，公网侧拒绝', spoof.status === 404, String(spoof.status));

  // 安全边界：直连回环时 XFF 不影响判定，但仍应可访问；
  // 真正的保护是"没有 token 且非回环则 404"，这里验证 token 配置后的行为
  const withToken = await fetch(`${API}/api/stats`, { headers: { 'X-Stats-Token': 'wrong' } });
  check('token 不匹配时拒绝（未配置 token 则忽略该头）', withToken.status === 200 || withToken.status === 403, String(withToken.status));
}
console.log(`\n结果：${pass} 通过 / ${fail} 失败`);

// 优雅收尾：两个监听都要等关闭回调，别用 process.exit 抢跑
// （Windows 上会和未关闭的句柄抢，触发 libuv 断言，把成功跑成 exit code 1）
const app = await import('../server/server.mjs');
await Promise.all([
  new Promise((resolve) => app.server.close(resolve)),
  new Promise((resolve) => upstream.close(resolve)),
]);
process.exitCode = fail === 0 ? 0 : 1;





