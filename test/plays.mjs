/**
 * plays.mjs —— 对局记录测试。
 *
 * 记录是"会失败"这件事的证据，所以既要真的写进去，也要防止写脏：
 *   1. 一局结束能存下来，列表和战绩都能读回
 *   2. 战绩按副本隔离，换副本互不影响
 *   3. 别人的副本不能挂记录（404）
 *   4. 未知行动 / 非法数值 / 非法结局一律拒
 *   5. 游客也能记（否则未登录玩家没有战绩）
 *   6. 删除副本时记录级联删掉
 *
 * 跑法：node test/plays.mjs
 */

import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORT = 18921;
const BASE = `http://127.0.0.1:${PORT}`;
const DATA_DIR = mkdtempSync(join(tmpdir(), 'dread-plays-'));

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

const app = spawn(process.execPath, [join('server', 'server.mjs')], {
  stdio: 'inherit',
  env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', DATA_DIR, LLM_BASE_URL: '', LLM_KEY: '', IMAGE_BASE_URL: '', IMAGE_KEY: '' },
});
await waitFor('应用就绪', async () => (await fetch(`${BASE}/api/health`)).ok, 20000);

function client() {
  let cookie = '';
  return async (path, { method = 'GET', body = null } = {}) => {
    const init = { method, headers: { Accept: 'application/json' } };
    if (cookie) init.headers.Cookie = cookie;
    if (body !== null) {
      init.headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(body);
    }
    const res = await fetch(`${BASE}${path}`, init);
    const set = res.headers.get('set-cookie');
    if (set) {
      const first = set.split(';')[0];
      cookie = first.endsWith('=') ? '' : first;
    }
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
  title: '对局记录测试副本',
  intro: '这一段简介只是为了让记录里有个像样的标题，长度需要过校验器的时候才用得上，保存副本本身不校验。',
  place: '钟楼废墟',
  dimension: '现实层',
  difficulty: '微恐',
  rules: ['规则一', '规则二', '规则三'],
  entities: [{ name: '值夜人', form: '旧制服', behavior: '巡视', tell: '影子慢半拍' }],
  keyChoices: [
    { choice: '先看值班簿还是先去钟室', consequence: '先看簿子能拿到真实日期' },
    { choice: '钟响时留在原地还是继续下楼', consequence: '原地会重置这一层' },
  ],
  endings: [
    { title: '准点离场', condition: '第二次钟响前下楼', text: '你推开门，路灯刚好亮起。' },
    { title: '成为管理员', condition: '走进亮灯的钟室', text: '你开始记录别人的名字。' },
  ],
  reward: '黄铜钥匙',
  cost: '忘掉这十三分钟',
  task: '找到值班簿并离开',
  mechanism: '钟楼每十三分钟重置一次走廊布局，墙上的日历跟着回退一天，只有月光照到的楼梯始终通向下层。',
  truth: '报时机关是老钟匠留下的，用来确认晚归的人有没有安全离开，重置其实是把走错的路退回上一步。',
  type: '恐怖探索',
  size: '中型副本',
  style: '中式恐怖',
  image: '/assets/covers/clocktower.webp',
  label: '中型副本 · 新手·微恐 · 中式恐怖',
  id: 'CASE-101',
  source: 'model',
};

const play = (choices, endingKind = 'lost', extra = {}) => ({
  choices,
  turns: choices.length,
  clue: 0,
  sanity: 0,
  timeLeft: 5,
  endingKind,
  endingTitle: '成为管理员',
  recordId: 'CASE-101',
  title: '对局记录测试副本',
  difficulty: '微恐',
  ...extra,
});

const owner = client();
const other = client();
const guest = client();
let caseKey = '';
let otherCaseKey = '';

console.log('== 准备 ==');
{
  await owner('/api/auth/register', { method: 'POST', body: { username: 'playowner', password: 'owner-pass-1' } });
  await other('/api/auth/register', { method: 'POST', body: { username: 'playother', password: 'other-pass-1' } });
  caseKey = (await owner('/api/cases', { method: 'POST', body: { record } })).json?.caseKey || '';
  otherCaseKey = (await owner('/api/cases', { method: 'POST', body: { record: { ...record, title: '第二份副本' } } })).json?.caseKey || '';
  check('两份副本都建好了', Boolean(caseKey) && Boolean(otherCaseKey));
}

console.log('== 存一局并读回 ==');
{
  const created = await owner('/api/plays', { method: 'POST', body: { ...play(['observe', 'observe', 'force', 'force', 'force', 'force']), caseKey } });
  check('保存成功', created.json?.ok === true, JSON.stringify(created.json).slice(0, 120));
  check('返回了 id', Boolean(created.json?.id));

  const list = await owner(`/api/plays?caseKey=${caseKey}`);
  check('列表能读到', list.json?.plays?.length === 1, String(list.json?.plays?.length));
  const saved = list.json?.plays?.[0];
  check('选择序列完整保存', JSON.stringify(saved?.choices) === JSON.stringify(['observe', 'observe', 'force', 'force', 'force', 'force']), JSON.stringify(saved?.choices));
  check('结局类型正确', saved?.endingKind === 'lost', saved?.endingKind);
  check('战绩有统计', list.json?.stats?.total === 1, JSON.stringify(list.json?.stats));
  check('失败局的通关率是 0', list.json?.stats?.clearRate === 0, String(list.json?.stats?.clearRate));
}

console.log('== 战绩按副本隔离 ==');
{
  await owner('/api/plays', { method: 'POST', body: { ...play(['observe', 'observe', 'follow', 'follow', 'follow', 'follow', 'follow', 'follow', 'follow', 'follow'], 'best'), caseKey } });
  await owner('/api/plays', { method: 'POST', body: { ...play(['observe'], 'normal'), caseKey: otherCaseKey } });

  const a = await owner(`/api/plays?caseKey=${caseKey}`);
  const b = await owner(`/api/plays?caseKey=${otherCaseKey}`);
  check('第一份副本 2 局', a.json?.stats?.total === 2, String(a.json?.stats?.total));
  check('第二份副本 1 局', b.json?.stats?.total === 1, String(b.json?.stats?.total));
  check('第一份通关率 50%', a.json?.stats?.clearRate === 50, String(a.json?.stats?.clearRate));
  check('第二份通关率 100%', b.json?.stats?.clearRate === 100, String(b.json?.stats?.clearRate));
  check('按 best 计数', a.json?.stats?.byKind?.best === 1, JSON.stringify(a.json?.stats?.byKind));

  const others = await other(`/api/plays?caseKey=${caseKey}`);
  check('别人看不到我的记录', others.json?.plays?.length === 0, JSON.stringify(others.json?.plays));
}

console.log('== 越权 ==');
{
  const stolen = await other('/api/plays', { method: 'POST', body: { ...play(['observe']), caseKey } });
  check('往别人的副本里塞记录 -> 404', stolen.status === 404, String(stolen.status));

  const mineAfter = await owner(`/api/plays?caseKey=${caseKey}`);
  check('自己的统计没被污染', mineAfter.json?.stats?.total === 2, String(mineAfter.json?.stats?.total));
}

console.log('== 非法输入 ==');
{
  // 新增的方向性行动必须和服务端白名单对齐，否则那一局会静默记不上
  const stance = await owner('/api/plays', {
    method: 'POST',
    body: { ...play(['careful', 'observe', 'bold'], 'normal'), caseKey: otherCaseKey },
  });
  check('谨慎/冒进也能记录', stance.json?.ok === true, JSON.stringify(stance.json).slice(0, 120));

  const cases = [
    ['未知行动', { ...play(['observe', 'teleport']), caseKey }],
    ['非法结局类型', { ...play(['observe'], 'victory'), caseKey }],
    ['空选择序列', { ...play([]), caseKey }],
    ['数值为负', { ...play(['observe']), caseKey, turns: -1 }],
    ['数值超范围', { ...play(['observe']), caseKey, clue: 999 }],
  ];
  for (const [name, body] of cases) {
    const res = await owner('/api/plays', { method: 'POST', body });
    check(`${name} 被拒`, res.status === 400, `${res.status} ${JSON.stringify(res.json).slice(0, 80)}`);
  }
}

console.log('== 游客也能记 ==');
{
  const res = await guest('/api/plays', { method: 'POST', body: play(['observe', 'force'], 'bad') });
  check('游客保存成功', res.json?.ok === true, JSON.stringify(res.json).slice(0, 120));
  const list = await guest('/api/plays');
  check('游客能读回自己的记录', list.json?.plays?.length === 1, String(list.json?.plays?.length));
  check('不带 caseKey 时没有统计', list.json?.stats === null, JSON.stringify(list.json?.stats));
}

console.log('== 分享链接可以让别人来玩 ==');
{
  // 主人开分享
  const share = await owner(`/api/cases/${otherCaseKey}/share`, { method: 'POST' });
  const token = share.json?.token || '';
  check('主人成功创建分享', Boolean(token), JSON.stringify(share.json).slice(0, 100));

  // 陌生人拿着 token 记一局（不校验副本归属，但要校验 token 有效）
  const played = await other('/api/plays', {
    method: 'POST',
    body: { ...play(['observe', 'bold'], 'normal', { endingTitle: '准点离场' }), shareToken: token },
  });
  check('凭分享 token 能记录对局', played.json?.ok === true, JSON.stringify(played.json).slice(0, 120));

  // 没有 token 就不行
  const noToken = await other('/api/plays', { method: 'POST', body: { ...play(['observe'], 'lost'), caseKey: otherCaseKey } });
  check('没有 token 仍然 404', noToken.status === 404, String(noToken.status));

  // 伪造 token 也不行
  const fakeToken = await other('/api/plays', { method: 'POST', body: { ...play(['observe'], 'lost'), shareToken: 'not-a-real-token' } });
  check('伪造 token 404', fakeToken.status === 404, String(fakeToken.status));

  // 热度是跨用户的
  const hot = await owner(`/api/plays?caseKey=${otherCaseKey}`);
  check('热度统计到别人那一局', hot.json?.popularity?.plays === 3, JSON.stringify(hot.json?.popularity));
  check('玩家数按人算', hot.json?.popularity?.players === 2, JSON.stringify(hot.json?.popularity));

  // 陌生人自己看自己的记录：能读到，但统计只算他的
  const mine = await other(`/api/plays?shareToken=${token}`);
  check('凭 token 能读战绩', mine.json?.stats?.total === 1, JSON.stringify(mine.json?.stats));
  check('读战绩时带热度', mine.json?.popularity?.plays === 3, JSON.stringify(mine.json?.popularity));
}

console.log('== 结局收集 ==');
{
  // 再补一局不同结局，收集数应该增加
  const share = await owner(`/api/cases/${otherCaseKey}/share`, { method: 'POST' });
  const token = share.json?.token;
  await owner('/api/plays', {
    method: 'POST',
    body: { ...play(['observe', 'observe', 'follow', 'follow'], 'best', { endingTitle: '准点离场' }), caseKey: otherCaseKey },
  });
  const list = await owner(`/api/plays?caseKey=${otherCaseKey}`);
  check('返回个人最佳', list.json?.best?.endingKind === 'best', JSON.stringify(list.json?.best));
  check('最佳带上线索与步数', typeof list.json?.best?.clue === 'number' && typeof list.json?.best?.turns === 'number', JSON.stringify(list.json?.best));
  check('解锁列表返回已见结局', Array.isArray(list.json?.unlocked) && list.json.unlocked.length >= 2, JSON.stringify(list.json?.unlocked));

  const guestUnlocked = await other(`/api/plays?shareToken=${token}`);
  check('别人的收集不会被算进来', (guestUnlocked.json?.unlocked || []).length === 1, JSON.stringify(guestUnlocked.json?.unlocked));
}

console.log('== 每日副本 ==');
{
  const dayKey = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(new Date());
    const twoDaysAgo = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(new Date(Date.now() - 2 * 86400000));

  const ok = await owner('/api/plays', { method: 'POST', body: { ...play(['careful', 'observe', 'bold'], 'normal'), challengeDay: dayKey } });
  check('今天的挑战能记录', ok.json?.ok === true, JSON.stringify(ok.json).slice(0, 120));

  const otherPlay = await other('/api/plays', { method: 'POST', body: { ...play(['observe', 'force', 'force'], 'lost'), challengeDay: dayKey } });
  check('别人也能记同一天的挑战', otherPlay.json?.ok === true, JSON.stringify(otherPlay.json).slice(0, 120));

  const stale = await owner('/api/plays', { method: 'POST', body: { ...play(['observe'], 'lost'), challengeDay: twoDaysAgo } });
  check('隔天的挑战被拒', stale.status === 400, `${stale.status} ${JSON.stringify(stale.json).slice(0, 80)}`);

  const both = await owner('/api/plays', { method: 'POST', body: { ...play(['observe'], 'lost'), challengeDay: dayKey, caseKey } });
  check('挑战不能挂到具体副本上', both.status === 400, String(both.status));

  const day = await owner(`/api/plays?day=${dayKey}`);
  check('按天能读回我的记录', day.json?.plays?.length === 1, String(day.json?.plays?.length));
  check('全站统计按天聚合', day.json?.daily?.players === 2, JSON.stringify(day.json?.daily));
  check('全站统计有通关率', typeof day.json?.daily?.clearRate === 'number', JSON.stringify(day.json?.daily));

  const badDay = await owner('/api/plays?day=not-a-date');
  check('非法日期被拒', badDay.status === 400, String(badDay.status));
}

console.log('== 战绩册汇总 ==');
{
  const res = await owner('/api/plays/summary');
  check('汇总能读', res.json?.ok === true, JSON.stringify(res.json).slice(0, 120));
  const list = res.json?.cases || [];
  check('列出玩过的副本', list.length >= 1, String(list.length));
  const first = list.find((item) => item.caseKey === otherCaseKey) || list[0];
  check('带局数与通关率', typeof first?.plays === 'number' && typeof first?.clearRate === 'number', JSON.stringify(first));
  check('带结局收集数', typeof first?.endingsSeen === 'number' && typeof first?.endingsTotal === 'number', JSON.stringify(first));
  check('按最近游玩倒序', list.length < 2 || list[0].lastAt >= list[1].lastAt, JSON.stringify(list.map((i) => i.lastAt)));
  check('每日挑战单独汇总', (res.json?.daily?.days || 0) >= 1, JSON.stringify(res.json?.daily));

  // 系列总览：造一条 3 部曲，看战绩册能不能按系列归组
  {
    const mk = async (title, parentKey = null) => {
      const body = { record: { ...record, title } };
      if (parentKey) body.parentKey = parentKey;
      return owner('/api/cases', { method: 'POST', body });
    };
    const a = await mk('系列甲');
    const b = await mk('系列乙', a.json.caseKey);
    await mk('系列丙', b.json.caseKey);
    const summary = await owner('/api/plays/summary');
    const series = summary.json?.series || [];
    const hit = series.find((s) => s.titles?.includes('系列甲'));
    check('战绩册返回系列', Array.isArray(series), JSON.stringify(series).slice(0, 120));
    check('系列按根归组', Boolean(hit), JSON.stringify(series.map((s) => s.title)));
    check('系列含三部', hit?.count === 3, String(hit?.count));
    check('系列顺序正确', hit?.titles?.join('>') === '系列甲>系列乙>系列丙', hit?.titles?.join('>'));
    check('系列带封面字段', hit !== undefined && 'coverUrl' in hit, JSON.stringify(hit && Object.keys(hit)));
    check('没有配图时封面为空', hit?.coverUrl === null, String(hit?.coverUrl));
  }
  const otherSummary = await other('/api/plays/summary');
  const mine = new Set((otherSummary.json?.cases || []).map((i) => i.caseKey));
  check('别人只看到自己的战绩', !mine.has(caseKey) || mine.size === 1, JSON.stringify([...mine]).slice(0, 120));
}

console.log('== 删除副本级联清记录 ==');
{
  await owner(`/api/cases/${caseKey}`, { method: 'DELETE' });
  const list = await owner(`/api/plays?caseKey=${caseKey}`);
  check('记录随副本一起删除', list.json?.plays?.length === 0, String(list.json?.plays?.length));
  check('统计也归零', list.json?.stats?.total === 0, String(list.json?.stats?.total));
}

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);

app.kill();
await sleep(400);
try {
  rmSync(DATA_DIR, { recursive: true, force: true });
} catch {
  /* ignore */
}
process.exitCode = fail === 0 ? 0 : 1;







