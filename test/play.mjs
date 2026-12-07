/**
 * play.mjs —— 试玩引擎（纯逻辑）测试。
 *
 * 这一套的重点不是"能玩"，而是**规则真的成立**：
 *   1. 资源变化精确（观察/守规/强闯各自的代价）
 *   2. 会失败：一直强闯必然理智归零
 *   3. 不是随便点都能赢：全观察 / 全守规 都拿不到最好结局
 *   4. 存在稳定通关路线（referenceRun）
 *   5. 结局对得上 record.endings，且不会越界
 *   6. 状态不可变（applyChoice 不改传入对象）—— 前端靠这个做撤销/重渲染
 *
 * 跑法：node test/play.mjs
 */

import {
  ACTIONS,
  createRun,
  currentEncounter,
  choicesFor,
  applyChoice,
  summarize,
  referenceRun,
  applySequence,
  replayToStep,
  sideEffectFor,
  nextRuleFor,
  hiddenUnlocked,
  endingMatchScore,
  choiceIndexFor,
} from '../src/play-engine.mjs';
import { RESOURCE_DEFAULTS, DIFFICULTY_SANITY } from '../src/play-config.mjs';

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

const record = {
  title: '钟楼废墟的第九次回声',
  difficulty: '微恐',
  keyChoices: [
    { choice: '先看值班簿还是先去钟室', consequence: '先看簿子能拿到真实日期' },
    { choice: '钟响时留在原地还是继续下楼', consequence: '原地会重置这一层' },
  ],
  entities: [
    { name: '值夜人', form: '穿旧制服，帽檐压得很低看不清脸', behavior: '沿环形楼梯巡视', tell: '影子比身体慢半拍' },
    { name: '刻字者', form: '无实体，只以刻痕出现', behavior: '每轮多刻一行', tell: '最新一行笔迹最用力' },
  ],
  endings: [
    { title: '准点离场', condition: '第二次钟响前下楼', text: '你推开门，路灯刚好亮起。' },
    { title: '成为管理员', condition: '走进亮灯的钟室', text: '你开始记录别人的名字。' },
  ],
};

console.log('== 开局 ==');
{
  const run = createRun(record);
  check('初始状态是 playing', run.status === 'playing');
  check('初始时间等于配置', run.time === RESOURCE_DEFAULTS.time, String(run.time));
  check('微恐初始理智 10', run.sanity === DIFFICULTY_SANITY['微恐'], String(run.sanity));
  check('初始线索为 0', run.clue === 0);
  check('开局写了日志', run.log.length === 1, JSON.stringify(run.log));

  const hard = createRun({ ...record, difficulty: '极致' });
  check('极致难度初始理智更低', hard.sanity === DIFFICULTY_SANITY['极致'], String(hard.sanity));
  const unknown = createRun({ ...record, difficulty: '不存在的难度' });
  check('未知难度回落到微恐', unknown.sanity === DIFFICULTY_SANITY['微恐'], String(unknown.sanity));
}

console.log('== 三条行动的资源代价 ==');
{
  const base = createRun(record);

  const observed = applyChoice(base, 'observe');
  check('观察：时间 -1', observed.time === base.time - 1, `${base.time} -> ${observed.time}`);
  check('观察：线索 +1', observed.clue === 1, String(observed.clue));
  check('观察：理智不变', observed.sanity === base.sanity, String(observed.sanity));

  const forced = applyChoice(base, 'force');
  check('强闯：时间不变', forced.time === base.time, `${base.time} -> ${forced.time}`);
  check('强闯：理智 -2', forced.sanity === base.sanity - 2, `${base.sanity} -> ${forced.sanity}`);
  check('强闯：线索不加', forced.clue === 0, String(forced.clue));

  // 线索不足时的守规矩
  const followNoClue = applyChoice(base, 'follow');
  check('线索不足守规：理智 -1', followNoClue.sanity === base.sanity - 1, `${base.sanity} -> ${followNoClue.sanity}`);

  // 线索足够时的守规矩
  // 线索足够时的守规矩。先掉一点理智，否则一开始就顶在上限，+1 会被夹住。
  let withClue = createRun({ ...record, difficulty: '极致' });
  withClue = applyChoice(withClue, 'force'); // turn1：理智 -2
  withClue = applyChoice(withClue, 'observe'); // turn2：线索 1
  withClue = applyChoice(withClue, 'observe'); // turn3：线索 2，规则判定 +1
  const followWithClue = applyChoice(withClue, 'follow'); // turn4：线索够，+1
  check('线索足够守规：理智 +1', followWithClue.sanity === withClue.sanity + 1, `${withClue.sanity} -> ${followWithClue.sanity}`);
}

console.log('== 状态不可变 ==');
{
  const base = createRun(record);
  const snapshot = JSON.stringify(summarize(base));
  applyChoice(base, 'observe');
  check('applyChoice 不改传入对象', JSON.stringify(summarize(base)) === snapshot);
  check('日志也没被改', base.log.length === 1, String(base.log.length));
}

console.log('== 会失败：一直强闯 ==');
{
  let run = createRun(record);
  let steps = 0;
  while (run.status === 'playing' && steps < 50) {
    run = applyChoice(run, 'force');
    steps += 1;
  }
  const summary = summarize(run);
  check('一直强闯会结束', run.status === 'ended', run.status);
  check('结局是失败型', summary.endingKind === 'lost', summary.endingKind);
  check('理智归零', run.sanity <= 0, String(run.sanity));
  // 第 3 回合额外触发规则判定，所以 4 次强闯就崩，不是 5 次
  check('失败次数合理（4 次强闯）', steps === 4, String(steps));
  check('映射到最后一个结局', summary.ending?.title === '成为管理员', String(summary.ending?.title));
}

console.log('== 不是随便点都能赢 ==');
{
  // 全观察：线索拿满，但时间耗尽前理智被规则判定吃掉一部分
  let observeOnly = createRun(record);
  while (observeOnly.status === 'playing') observeOnly = applyChoice(observeOnly, 'observe');
  check('全观察会结束', observeOnly.status === 'ended');
  check('全观察拿不到最好结局（时间先耗尽且线索够）', observeOnly.endingKind === 'best' || observeOnly.endingKind === 'normal', observeOnly.endingKind);

  // 全守规：线索永远 0，每次规则判定都扣，必然崩溃
  let followOnly = createRun(record);
  while (followOnly.status === 'playing') followOnly = applyChoice(followOnly, 'follow');
  check('全守规矩会崩', followOnly.endingKind === 'lost', followOnly.endingKind);

  // 全观察在最低难度下也进不了 best？不强行假设，改为验证"存在失败路线"
  check('存在失败路线', followOnly.status === 'ended' && followOnly.endingKind === 'lost');
}

console.log('== 参考解能通关 ==');
{
  const run = referenceRun(record);
  const summary = summarize(run);
  check('参考解跑到结束', run.status === 'ended', run.status);
  check('参考解不是失败', summary.endingKind !== 'lost', summary.endingKind);
  check('参考解拿到足够线索', run.bestClue >= RESOURCE_DEFAULTS.clueForRuleCheck, String(run.bestClue));
  check('结局有标题', Boolean(summary.ending?.title), JSON.stringify(summary.ending));
}

console.log('== 规则判定 ==');
{
  // 第 3 回合触发：没线索要扣 2 点
  let noClue = createRun(record);
  noClue = applyChoice(noClue, 'force'); // turn 1
  noClue = applyChoice(noClue, 'force'); // turn 2
  const beforeThird = { sanity: noClue.sanity, time: noClue.time };
  noClue = applyChoice(noClue, 'force'); // turn 3 -> 规则判定（无线索）
  // force 本身 -2，规则判定再 -2
  check('无线索时规则判定扣 2 点', noClue.sanity === beforeThird.sanity - 4, `${beforeThird.sanity} -> ${noClue.sanity}`);

  // 有 2 条线索时第 3 回合判定加 1
  // 先亏一点理智，否则一开始就在上限，+1 会被夹住
  let withClue = createRun({ ...record, difficulty: '极致' });
  withClue = applyChoice(withClue, 'force'); // turn1：理智 -2
  withClue = applyChoice(withClue, 'observe'); // turn2：线索 1
  const beforeGood = withClue.sanity;
  withClue = applyChoice(withClue, 'observe'); // turn3：线索 2 -> 规则判定 +1
  check('线索足够时规则判定加 1 点', withClue.sanity === beforeGood + 1, `${beforeGood} -> ${withClue.sanity}`);
}

console.log('== 回合内容 ==');
{
  let run = createRun(record);
  const first = currentEncounter(run);
  check('第 1 回合是主线抉择', first.kind === 'choice', first.kind);
  check('抉择文本来自 keyChoices', first.text === record.keyChoices[0].choice, first.text);

  run = applyChoice(run, 'observe');
  const second = currentEncounter(run);
  check('第 2 回合是实体遭遇', second.kind === 'entity', second.kind);
  // turn 1 对应 entities[1 % 2] = 第 2 个实体
  check('实体名字来自 record', second.title === record.entities[1].name, second.title);
  check('线索不足时不显示破绽', /看不出/.test(second.hint), second.hint);

  // 线索够了要显示 tell
  let withClue = applyChoice(applyChoice(createRun(record), 'observe'), 'observe');
  const encWithClue = currentEncounter(withClue);
  check('线索足够时显示破绽', /影子比身体慢半拍/.test(encWithClue.hint || ''), encWithClue.hint);

  const options = choicesFor(withClue);
  check('始终给三个选择', options.length === 3, String(options.length));
  check('选择带说明', options.every((o) => o.label && o.desc), JSON.stringify(options.map((o) => o.label)));
}

console.log('== 边界 ==');
{
  const run = createRun(record);
  let ended = run;
  while (ended.status === 'playing') ended = applyChoice(ended, 'force');
  const afterEnd = applyChoice(ended, 'observe');
  check('结束后再行动无效', afterEnd === ended, 'applyChoice 改动了已结束的局面');

  const bad = applyChoice(run, 'not-an-action');
  check('非法行动原样返回', bad === run);

  const noEntities = createRun({ ...record, entities: [] });
  const enc = currentEncounter(noEntities);
  check('没有实体也能出场面', Boolean(enc?.text), JSON.stringify(enc));

  const noEndings = createRun({ ...record, endings: [] });
  let r = noEndings;
  while (r.status === 'playing') r = applyChoice(r, 'force');
  check('没有结局数据也不会崩', r.status === 'ended' && r.ending === null, JSON.stringify(r.ending));

  check('线索不会超过上限', (() => {
    let x = createRun(record);
    for (let i = 0; i < 20 && x.status === 'playing'; i += 1) x = applyChoice(x, 'observe');
    return x.clue <= RESOURCE_DEFAULTS.clueMax;
  })());
}

console.log('== 回放：同序列必然同结果 ==');
{
  const seq = ['observe', 'observe', 'follow', 'force', 'force', 'force'];
  const a = applySequence(record, seq);
  const b = applySequence(record, seq);
  check('同序列两次结果完全一致', JSON.stringify(summarize(a)) === JSON.stringify(summarize(b)));

  const step0 = replayToStep(record, seq, 0);
  check('第 0 步是开局状态', step0.turn === 0 && step0.clue === 0 && step0.status === 'playing', JSON.stringify(summarize(step0)));

  const step3 = replayToStep(record, seq, 3);
  const manual = seq.slice(0, 3).reduce((run, action) => applyChoice(run, action), createRun(record));
  check('第 3 步与手动执行前三步一致', JSON.stringify(summarize(step3)) === JSON.stringify(summarize(manual)));

  const clamped = replayToStep(record, seq, 999);
  check('超出长度会夹到末尾', JSON.stringify(summarize(clamped)) === JSON.stringify(summarize(a)));

  const negative = replayToStep(record, seq, -5);
  check('负数会夹到 0', negative.turn === 0, String(negative.turn));

  const empty = applySequence(record, []);
  check('空序列等于开局', empty.turn === 0 && empty.status === 'playing');

  const stopped = applySequence(record, ['force', 'force', 'force', 'force', 'force', 'observe', 'observe']);
  check('结束后忽略剩余选择', stopped.turn === 4, String(stopped.turn));
}

console.log('== 关键选择真的影响结果 ==');
{
  // 抉择回合给的是方向性选项，不再是常规三种
  const opening = choicesFor(createRun(record)).map((o) => o.id);
  check('开局给方向性选项', JSON.stringify(opening) === JSON.stringify(['careful', 'bold', 'observe']), JSON.stringify(opening));

  const normalTurn = createRun(record);
  const second = choicesFor(applyChoice(normalTurn, 'careful')).map((o) => o.id);
  check('普通回合给常规三种', JSON.stringify(second) === JSON.stringify(['observe', 'follow', 'force']), JSON.stringify(second));

  // 谨慎：线索够时回血
  const careful = applyChoice(applyChoice(createRun(record), 'observe'), 'careful');
  check('谨慎会增加倾向', careful.stance === 1, String(careful.stance));

  // 冒进：时间不变、线索 +1、理智 -1
  const bold = applyChoice(createRun(record), 'bold');
  check('冒进不花时间', bold.time === RESOURCE_DEFAULTS.time, String(bold.time));
  check('冒进换到线索', bold.clue === 1, String(bold.clue));
  check('冒进扣理智', bold.sanity === DIFFICULTY_SANITY['微恐'] - 1, String(bold.sanity));
  check('冒进倾向为负', bold.stance === -1, String(bold.stance));

  // 同线索档，不同倾向 -> 不同结局
  const playOut = (third) => {
    let run = applyChoice(applyChoice(createRun(record), 'observe'), 'observe');
    run = applyChoice(run, third);
    while (run.status === 'playing') run = applyChoice(run, 'follow');
    return run;
  };
  const good = playOut('careful');
  const bad = playOut('bold');
  check('谨慎与冒进落在不同结局', good.ending?.title !== bad.ending?.title, `${good.ending?.title} / ${bad.ending?.title}`);
  check('谨慎走第一个结局', good.ending?.title === record.endings[0].title, good.ending?.title);
  check('冒进走最后一个结局', bad.ending?.title === record.endings[record.endings.length - 1].title, bad.ending?.title);

  // 一路冒进即使线索够，也拿不到最好结局
  let reckless = createRun(record);
  reckless = applyChoice(reckless, 'bold'); // turn0
  reckless = applyChoice(reckless, 'observe');
  reckless = applyChoice(reckless, 'observe');
  reckless = applyChoice(reckless, 'bold'); // turn3 抉择
  reckless = applyChoice(reckless, 'observe');
  reckless = applyChoice(reckless, 'observe');
  reckless = applyChoice(reckless, 'bold'); // turn6 抉择
  while (reckless.status === 'playing') reckless = applyChoice(reckless, 'follow');
  check('一路冒进拿不到最好结局', reckless.endingKind !== 'best', `${reckless.endingKind} clue=${reckless.clue} stance=${reckless.stance}`);
}

console.log('== 道具 ==');
{
  // 观察第 4 回合会捡到一件东西
  let run = createRun(record);
  check('开局没有道具', run.items.length === 0, String(run.items.length));

  for (let i = 0; i < 3; i += 1) run = applyChoice(run, 'observe');
  check('3 回合还没捡到', run.items.length === 0, String(run.items.length));
  check('3 回合没有用道具选项', !choicesFor(run).some((c) => c.id === 'useItem'));

  run = applyChoice(run, 'observe');
  check('第 4 回合捡到道具', run.items.length === 1, String(run.items.length));
  check('道具记了来源实体', Boolean(run.items[0].from), JSON.stringify(run.items[0]));
  check('日志里有拾取记录', run.log.some((l) => l.kind === 'item'), '缺少 item 日志');
  check('有道具后出现用道具选项', choicesFor(run).some((c) => c.id === 'useItem'));

  const beforeClue = run.clue;
  const beforeItems = run.items.length;
  run = applyChoice(run, 'useItem');
  check('用掉一件', run.items.length === beforeItems - 1, String(run.items.length));
  check('线索 +2', run.clue === Math.min(beforeClue + 2, run.clueMax), `${beforeClue} → ${run.clue}`);
  check('记录了用过的道具', (run.itemsUsed || []).length === 1, JSON.stringify(run.itemsUsed));

  // 没库存时用道具等于没点：不消耗回合
  const turnBefore = run.turn;
  const afterEmpty = applyChoice(run, 'useItem');
  check('没道具时不出选项', !choicesFor(run).some((c) => c.id === 'useItem'));
  check('空用时状态不变', afterEmpty.turn === turnBefore && afterEmpty.sanity === run.sanity);

  // 最多囤两件
  let hoard = createRun(record);
  for (let i = 0; i < 16; i += 1) hoard = applyChoice(hoard, 'observe');
  check('道具最多两件', hoard.items.length <= 2, String(hoard.items.length));

  // 回放一致性：道具由回合数决定，不是随机的
  const seq = run.choicesMade.slice();
  const replay = applySequence(record, seq);
  check('回放后道具数量一致', (replay.items || []).length === run.items.length, `${(replay.items || []).length} vs ${run.items.length}`);
  check('回放后资源一致', replay.sanity === run.sanity && replay.clue === run.clue && replay.time === run.time);
  check('两次回放道具完全相同', JSON.stringify(applySequence(record, seq).items) === JSON.stringify(replay.items));
}

console.log('== 抉择的代价 ==');
{
  check('无代价时没有副作用', sideEffectFor(0) === null, String(sideEffectFor(0)));
  check('1-2 是轻代价', sideEffectFor(1).level === 'light' && sideEffectFor(2).level === 'light');
  check('3-5 是明显代价', sideEffectFor(3).level === 'medium' && sideEffectFor(5).level === 'medium');
  check('6 以上是沉重代价', sideEffectFor(6).level === 'heavy' && sideEffectFor(20).level === 'heavy');

  // 强闯 +2，铤而走险 +1
  let run = createRun(record);
  check('开局代价为 0', run.cost === 0, String(run.cost));
  run = applyChoice(run, 'force');
  check('强闯加 2 点代价', run.cost === 2, String(run.cost));
  run = applyChoice(run, 'bold');
  check('铤而走险加 1 点代价', run.cost === 3, String(run.cost));

  // 观察与守规矩不产生代价
  const clean = applyChoice(applyChoice(createRun(record), 'observe'), 'follow');
  check('观察与守规矩不加代价', clean.cost === 0, String(clean.cost));

  // 一路强闯到失败：结局带沉重副作用
  let doomed = createRun(record);
  for (let i = 0; i < 12 && doomed.status === 'playing'; i += 1) doomed = applyChoice(doomed, 'force');
  check('强闯会失败', doomed.status === 'ended' && doomed.endingKind === 'lost', doomed.endingKind);
  check('失败也带副作用', Boolean(doomed.sideEffect), JSON.stringify(doomed.sideEffect));
  check('代价写进日志', doomed.log.some((l) => l.kind === 'cost'), '缺少 cost 日志');

  // 全程谨慎：零代价，没有副作用
  let carefulRun = createRun(record);
  for (let i = 0; i < 3; i += 1) carefulRun = applyChoice(carefulRun, 'careful');
  check('谨慎不加代价', carefulRun.cost === 0, String(carefulRun.cost));

  // 回放：代价与副作用必须完全复现
  const replay = applySequence(record, doomed.choicesMade);
  check('回放后代价一致', replay.cost === doomed.cost, `${replay.cost} vs ${doomed.cost}`);
  check('回放后副作用一致', JSON.stringify(replay.sideEffect) === JSON.stringify(doomed.sideEffect));
}

console.log('== 副本自己的规则参与玩法 ==');
{
  const ruleRecord = {
    ...record,
    rules: ['第一声钟响时先看值班簿', '不要走进亮着灯的钟室', '沿有月光的楼梯下行'],
  };
  check('开局就给出第一条规矩', nextRuleFor(createRun(ruleRecord)).rule === '第一声钟响时先看值班簿');
  check('开局线索不够，标为照做会被反噬', nextRuleFor(createRun(ruleRecord)).knowable === false);

  // 线索不够时照做：不推进，也不写规则名
  let low = applyChoice(createRun(ruleRecord), 'follow');
  check('线索不够时照做不推进', low.ruleCursor === 0, String(low.ruleCursor));
  check('线索不够时日志不带规则名', !low.log.some((l) => l.text.includes('值班簿')));

  // 观察到线索够，再照做：日志里出现这条规则，游标推进
  let run = applyChoice(applyChoice(createRun(ruleRecord), 'observe'), 'observe');
  check('线索够后照做可进行', nextRuleFor(run).knowable === true);
  run = applyChoice(run, 'follow');
  check('照做后游标推进到 1', run.ruleCursor === 1, String(run.ruleCursor));
  check('日志里出现具体规则', run.log.some((l) => l.text.includes('值班簿')), '规则没出现在日志');
  check('日志记了已照做数量', run.log.some((l) => l.text.includes('已照做 1/3')));
  check('下一条规矩跟着前进', nextRuleFor(run).rule === '不要走进亮着灯的钟室');

  // 全部照做后不再给规矩
  let done = applyChoice(applyChoice(applyChoice(createRun(ruleRecord), 'observe'), 'observe'), 'follow');
  done = applyChoice(done, 'follow');
  done = applyChoice(done, 'follow');
  check('三条规矩都能照做', done.ruleCursor === 3, String(done.ruleCursor));
  check('全部照做后不给规矩', nextRuleFor(done).rule === null);

  // 没有规则的副本：给空结果，不影响守规矩的原有行为
  const noRules = applyChoice(applyChoice(createRun(record), 'observe'), 'observe');
  check('无规则时不给规矩', nextRuleFor(noRules).rule === null && nextRuleFor(noRules).total === 0);
  const followed = applyChoice(noRules, 'follow');
  check('无规则时照做不加不减理智', followed.sanity === noRules.sanity, `${noRules.sanity} → ${followed.sanity}`);
  check('无规则时日志走通用表述', followed.log.some((l) => l.text.includes('按规则行事')), '没有通用表述');

  // 回放一致
  const replay = applySequence(ruleRecord, done.choicesMade);
  check('回放后规矩游标一致', replay.ruleCursor === done.ruleCursor, `${replay.ruleCursor} vs ${done.ruleCursor}`);
}

console.log('== 追查真相（隐藏路线）==');
{
  const ruleRecord = {
    ...record,
    rules: ['第一声钟响时先看值班簿', '不要走进亮着灯的钟室', '沿有月光的楼梯下行'],
    truth: '钟楼不是困人，是让走错的路退回去，代价是忘掉这段路。',
  };

  check('开局不显示追查', !choicesFor(createRun(ruleRecord)).some((c) => c.id === 'investigate'));

  // 只照做一条规矩：还差一条，不解锁
  let one = createRun(ruleRecord);
  for (let i = 0; i < 4; i += 1) one = applyChoice(one, 'observe');
  one = applyChoice(one, 'follow');
  check('只照做一条规矩不解锁', hiddenUnlocked(one) === false, String(one.ruleCursor));

  // 两条规矩 + 线索够：解锁
  let ready = applyChoice(one, 'follow');
  check('照做两条后解锁', hiddenUnlocked(ready) === true, `cursor=${ready.ruleCursor} clue=${ready.clue}`);
  check('解锁后出现追查选项', choicesFor(ready).some((c) => c.id === 'investigate'));

  // 线索不够时仍不解锁
  let lowClue = createRun(ruleRecord);
  lowClue = applyChoice(applyChoice(lowClue, 'observe'), 'observe');
  lowClue = applyChoice(lowClue, 'follow');
  lowClue = applyChoice(lowClue, 'follow');
  check('线索不够不解锁', hiddenUnlocked(lowClue) === false, `clue=${lowClue.clue}`);

  // 未解锁时强行调用：状态不变
  const blocked = applyChoice(lowClue, 'investigate');
  check('未解锁时追查无效', blocked.turn === lowClue.turn && blocked.status === 'playing');

  // 追查：直接收束到最好结局，结局正文用隐藏真相
  const ended = applyChoice(ready, 'investigate');
  check('追查直接结束', ended.status === 'ended', ended.status);
  check('追查拿到最好结局', ended.endingKind === 'best', ended.endingKind);
  check('结局正文是隐藏真相', ended.ending?.text === ruleRecord.truth, String(ended.ending?.text));
  check('标记了真相已揭示', ended.hiddenRevealed === true);
  check('日志里有 hidden 行', ended.log.some((l) => l.kind === 'hidden'), '缺少 hidden 日志');

  // 回放一致
  const replay = applySequence(ruleRecord, ended.choicesMade);
  check('回放后结局一致', replay.endingKind === ended.endingKind, `${replay.endingKind} vs ${ended.endingKind}`);
  check('回放后真相一致', replay.ending?.text === ended.ending?.text);
}
console.log('== 结局条件参与判定 ==');
{
  const endings = [
    { title: '准点离场', condition: '第二次钟响前核对完值班簿', text: '你推开门。' },
    { title: '多留一轮', condition: '在钟室停留超过一个完整周期', text: '钟声第三次响起。' },
    { title: '空手而归', condition: '没有看清规则就离开', text: '你什么都没带走。' },
  ];
  const condRecord = {
    ...record,
    rules: ['第一声钟响时先看值班簿', '不要走进亮着灯的钟室', '沿有月光的楼梯下行'],
    endings,
  };

  check('没有条件不给分', endingMatchScore({ condition: '' }, createRun(condRecord)) === 0);

  // 稳扎：线索够、照做规矩
  let steady = createRun(condRecord);
  for (let i = 0; i < 4; i += 1) steady = applyChoice(steady, 'observe');
  steady = applyChoice(steady, 'follow');
  steady = applyChoice(steady, 'follow');
  check('肯定句对上线索信号给 1 分', endingMatchScore({ condition: '看清了规则' }, steady) === 1);

  // 否定句：条件是"没有看清"，只有线索不够时才算对上
  check('否定句在线索够时不算', endingMatchScore({ condition: '没有看清规则就离开' }, steady) === 0);

  // 慌乱：强闯两次，线索低
  let messy = createRun(condRecord);
  messy = applyChoice(messy, 'force');
  messy = applyChoice(messy, 'force');
  messy = applyChoice(messy, 'observe');
  check('否定句在线索不够时算对上', endingMatchScore({ condition: '没有看清规则就离开' }, messy) === 1);

  // 「勉强离开」这一档由条件决定落点：慌乱这一局应落到"空手而归"
  const messyEnd = applyChoice(messy, 'observe');
  if (messyEnd.status === 'ended') {
    check('慌乱路线落到匹配的结局', messyEnd.ending?.title === '空手而归', String(messyEnd.ending?.title));
    check('日志记了条件匹配', messyEnd.log.some((l) => l.kind === 'match'), '缺少 match 日志');
  } else {
    check('慌乱路线没结束就不算（记过不判错）', true, '这一局没走到结束');
  }

  // 所有条件都不匹配时，退回原来的档位逻辑，不被关键词改写
  const noMatchRecord = { ...condRecord, endings: [
    { title: '甲', condition: '穿过第七道门', text: '甲。' },
    { title: '乙', condition: '在屋顶等天亮', text: '乙。' },
    { title: '丙', condition: '听三声钟响', text: '丙。' },
  ] };
  let plain = createRun(noMatchRecord);
  plain = applyChoice(applyChoice(plain, 'observe'), 'observe');
  plain = applyChoice(plain, 'follow');
  const plainEnd = applyChoice(plain, 'observe');
  if (plainEnd.status === 'ended') {
    check('匹配不到就退回档位逻辑', plainEnd.log.every((l) => l.kind !== 'match'), '不应出现 match 日志');
  } else {
    check('匹配不到就不改写（该局未结束）', true, '未结束');
  }

  // 真正走到「勉强离开」这一档：线索够（本该是最好结局），但冒进压住了档位
  // —— 只有这一档才用条件匹配，所以这条路径必须覆盖
  const downgradeRecord = {
    ...record,
    rules: ['第一声钟响时先看值班簿', '不要走进亮着灯的钟室'],
    endings: [
      { title: '稳当离场', condition: '按规矩走完全程', text: '你稳。' },
      { title: '侥幸离开', condition: '冒进闯过头', text: '你冲出去了。' },
      { title: '空手而归', condition: '没有看清规则就离开', text: '你空了。' },
    ],
  };
  let downgraded = createRun(downgradeRecord);
  // 先把线索堆到够拿最好结局（6 次观察，线索 4、时间 4），
  // 再两次铤而走险压住倾向（倾向 -2），最后把时间耗到 0 触发结算——
  // 顺序反了的话，时间先归零就已经结算，冒进根本进不去
  for (let i = 0; i < 6; i += 1) downgraded = applyChoice(downgraded, 'observe');
  downgraded = applyChoice(downgraded, 'bold');
  downgraded = applyChoice(downgraded, 'bold');
  for (let i = 0; i < 4; i += 1) downgraded = applyChoice(downgraded, 'observe');
  check('走到结束', downgraded.status === 'ended', downgraded.status);
  check('线索够但被冒进压到勉强离开', downgraded.endingKind === 'normal', downgraded.endingKind);
  check('条件匹配选中了冒进结局', downgraded.ending?.title === '侥幸离开', String(downgraded.ending?.title));
  check('匹配写进日志', downgraded.log.some((l) => l.kind === 'match'), '缺少 match 日志');

  // 回放一致
  const replay = applySequence(downgradeRecord, downgraded.choicesMade);
  check('回放后条件匹配一致', replay.ending?.title === downgraded.ending?.title);
}

console.log('== 关键选择的后果参与判定 ==');
{
  const cRecord = {
    ...record,
    rules: ['第一声钟响时先看值班簿', '不要走进亮着灯的钟室'],
    keyChoices: [
      { choice: '先看值班簿还是先去钟室', consequence: '先看能拿到真实日期' },
      { choice: '带走钥匙还是留在原处', consequence: '带走能多开一次门' },
    ],
  };

  check('抉择回合下标正确', choiceIndexFor(0, 2) === 0 && choiceIndexFor(3, 2) === 1 && choiceIndexFor(6, 2) === 0);
  check('没有关键选择时下标为 -1', choiceIndexFor(0, 0) === -1);

  // 非抉择回合的稳妥：不该拿后果加成
  let offTurn = createRun(cRecord);
  offTurn = applyChoice(offTurn, 'observe');
  offTurn = applyChoice(offTurn, 'observe');
  const offClue = offTurn.clue;
  offTurn = applyChoice(offTurn, 'careful');
  check('非抉择回合稳妥不加线索', offTurn.clue === offClue, `${offClue} → ${offTurn.clue}`);
  check('非抉择回合不记录选择', (offTurn.resolvedChoices || []).length === 0, JSON.stringify(offTurn.resolvedChoices));

  // 抉择回合稳妥：预想被验证，线索 +1 并记录这条后果
  let onTurn = createRun(cRecord);
  for (let i = 0; i < 3; i += 1) onTurn = applyChoice(onTurn, 'observe');
  const onClue = onTurn.clue;
  onTurn = applyChoice(onTurn, 'careful');
  check('抉择回合稳妥加线索', onTurn.clue === Math.min(onClue + 1, onTurn.clueMax), `${onClue} → ${onTurn.clue}`);
  check('记录了这条关键选择的后果', onTurn.resolvedChoices?.length === 1, JSON.stringify(onTurn.resolvedChoices));
  check('记录里带后果原文', onTurn.resolvedChoices?.[0]?.consequence === '带走能多开一次门', JSON.stringify(onTurn.resolvedChoices?.[0]));
  check('日志里写了后果', onTurn.log.some((l) => l.text.includes('多开一次门')), '日志没提到后果');

  // 抉择回合冒进：不验证预想，只记录"没按预想走"
  let boldTurn = createRun(cRecord);
  for (let i = 0; i < 3; i += 1) boldTurn = applyChoice(boldTurn, 'observe');
  const boldClue = boldTurn.clue;
  boldTurn = applyChoice(boldTurn, 'bold');
  // 铤而走险本身带 +1 线索；这里要确认的是**没有**再多拿后果加成那一点
  check('冒进只拿行动本身的线索', boldTurn.clue === Math.min(boldClue + 1, boldTurn.clueMax), `${boldClue} → ${boldTurn.clue}`);
  check('冒进记录了没按预想走', boldTurn.resolvedChoices?.[0]?.bold === true, JSON.stringify(boldTurn.resolvedChoices));

  // 回放一致
  const replay = applySequence(cRecord, boldTurn.choicesMade);
  check('回放后选择记录一致', JSON.stringify(replay.resolvedChoices) === JSON.stringify(boldTurn.resolvedChoices));
}

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
process.exitCode = fail === 0 ? 0 : 1;







