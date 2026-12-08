/**
 * adversary.mjs —— v4「它」与「它知道你」的单元测试（纯函数，不起服务）。
 *
 * 覆盖：对手引擎的确定性、意图合法化与降级、背叛与揭示、识破、信息不对称、
 * 跨周目记忆、老对局记录的兼容、问卷答案的清洗与脱敏。
 */
import {
  createRun,
  applyChoice,
  applySequence,
  replayToStep,
  choicesFor,
  adversaryRecordOf,
  adversaryViewFor,
  extractWorldMemorySnapshot,
  currentEncounter,
} from '../src/play-engine.mjs';
import { legalizeIntent, heuristicIntent, observe, fakeRule, cleanLine, compactMemory } from '../src/adversary.mjs';
import { sanitizeAnswer, sanitizeProfile, renderTokens, redactDeep, keepAllowedTokens, weaveRecord, slotsOf, QUESTIONS } from '../src/personal.mjs';

let pass = 0;
let fail = 0;
function check(name, cond, detail = '') {
  if (cond) {
    pass += 1;
    console.log(`  ✓ ${name}`);
  } else {
    fail += 1;
    console.log(`  ✗ ${name}${detail ? ` —— ${detail}` : ''}`);
  }
}

const record = {
  id: 'CASE-417',
  title: '钟楼废墟的第九次回声',
  difficulty: '惊悚',
  rules: ['不要数台阶', '钟响时站定', '不要回应敲门声'],
  keyChoices: [
    { choice: '先看值班簿还是先去钟室', consequence: '先看簿子能拿到真实日期' },
    { choice: '钟响时留在原地还是继续下楼', consequence: '原地会重置这一层' },
  ],
  entities: [
    { name: '值夜人', form: '旧制服', behavior: '巡视', tell: '影子慢半拍' },
    { name: '刻字者', form: '刻痕', behavior: '每轮多刻一行', tell: '笔迹最用力' },
    { name: '守钟女', form: '灰裙', behavior: '擦钟', tell: '从不眨眼' },
  ],
  endings: [
    { title: '准点离场', condition: '第二次钟响前下楼', text: '' },
    { title: '困在钟楼', condition: '', text: '' },
    { title: '成为管理员', condition: '走进亮灯的钟室', text: '' },
  ],
};

/** 有声音就照做的玩家：最容易被背叛 */
function playNaive(rec, opts, limit = 30) {
  let run = createRun(rec, opts);
  for (let i = 0; i < limit && run.status === 'playing'; i += 1) {
    const id = run.adversary?.voice?.advice || (run.clue < 2 ? 'observe' : choicesFor(run)[0].id);
    const next = applyChoice(run, id);
    run = next === run ? applyChoice(run, 'observe') : next;
  }
  return run;
}

console.log('== 开关与兼容 ==');
{
  const plain = createRun(record);
  check('默认不开对手（老回放与 v3 逐位一致）', !plain.adversary && !plain.adversaryInit);
  const seq = ['observe', 'observe', 'follow', 'careful', 'observe', 'follow', 'follow'];
  const a = applySequence(record, seq);
  const b = applySequence(record, seq, null);
  check('没有对手数据的回放与 v3 相同', JSON.stringify(a.log) === JSON.stringify(b.log) && a.sanity === b.sanity);
  const on = createRun(record, { adversary: {} });
  check('开对手后有「它」', on.adversary && on.adversary.name === '它');
  check('它的伪装是副本里的某个 NPC', record.entities.some((e) => e.name === on.adversary.disguise), on.adversary.disguise);
  check('开局日志提到它', on.log.some((l) => l.kind === 'adversary'));
  check('隐藏目标存在但不进日志', on.adversary.goalText && !on.log.some((l) => l.text.includes(on.adversary.goalText)));
}

console.log('== 确定性（启发式）==');
{
  const r1 = playNaive(record, { adversary: { slots: ['name'] } });
  const r2 = playNaive(record, { adversary: { slots: ['name'] } });
  check('同样的选择 → 同样的对手行动', JSON.stringify(r1.adversary.log) === JSON.stringify(r2.adversary.log));
  check('同样的选择 → 同样的结局', r1.endingKind === r2.endingKind && r1.sanity === r2.sanity);
  const saved = adversaryRecordOf(r1);
  check('启发式回合在记录里存 null', saved.intents.every((x) => x === null), JSON.stringify(saved.intents));
  const replayed = applySequence(record, r1.choicesMade, saved);
  check('按记录回放：日志逐条一致', JSON.stringify(replayed.log) === JSON.stringify(r1.log));
  check('按记录回放：揭示一致', JSON.stringify(replayed.reveal) === JSON.stringify(r1.reveal));
  const other = playNaive({ ...record, id: 'CASE-418' }, { adversary: {} });
  check('换一份副本，它的打法不同', JSON.stringify(other.adversary.log) !== JSON.stringify(r1.adversary.log));
}

console.log('== 模型意图：采纳、合法化、降级 ==');
{
  const run = createRun(record, { adversary: {} });
  const view = adversaryViewFor(run, 'observe');
  check('视图只给合法行动', Array.isArray(view.legal.acts) && view.legal.acts.includes('stalk') && !view.legal.acts.includes('betray'));
  check('视图不含个人答案字段', !JSON.stringify(view).includes('profile') && !('answers' in view));
  check('视图里玩家的「观察」在远处看不见', view.player.seen.at(-1).action === '?', JSON.stringify(view.player.seen));

  const intent = { act: 'whisper', target: 'observe', line: '值夜人贴着墙说：「观察，先别动。」', truthful: true, why: '先取信' };
  const a = applyChoice(run, 'observe', { intent });
  check('合法意图被采纳', a.adversary.log.at(-1).source === 'ai' && a.adversary.voice?.line === intent.line);
  check('采纳的意图写进回放数据', adversaryRecordOf(a).intents[0]?.act === 'whisper');
  const b = applySequence(record, ['observe'], adversaryRecordOf(a));
  check('带模型意图的回放一致', JSON.stringify(b.adversary) === JSON.stringify(a.adversary));

  const illegal = applyChoice(run, 'observe', { intent: { act: 'betray', target: 'force', line: '信我' } });
  check('信任不够时的「背叛」被拒，改用启发式', illegal.adversary.log.at(-1).source === 'rule' && adversaryRecordOf(illegal).intents[0] === null);
  const junk = applyChoice(run, 'observe', { intent: { act: 'delete_save', target: 'x' } });
  check('不认识的动作被拒', junk.adversary.log.at(-1).source === 'rule');
  const badTarget = applyChoice(run, 'observe', { intent: { act: 'whisper', target: 'investigate', line: '追查' } });
  check('建议了这回合选不了的行动 → 拒绝', badTarget.adversary.log.at(-1).source === 'rule');
  const noLine = legalizeIntent({ act: 'whisper', target: 'observe', line: '<script>' }, { adv: run.adversary, advice: ['observe'] });
  check('台词清洗后为空 → 拒绝', noLine === null || !/[<>]/.test(noLine.line), JSON.stringify(noLine));
  const longLine = cleanLine('x'.repeat(200) + '{{P.name}}{{evil}}<b>', 60);
  check('台词截到 60 字、去掉标记与未知占位符', Array.from(longLine).length <= 60 && !/[<>]|evil/.test(longLine), longLine);
  check('允许的占位符保留', cleanLine('是我，{{P.name}}。', 60, ['name']) === '是我，{{P.name}}。');
  check('没填的槽位占位符被删', cleanLine('是我，{{P.name}}。', 60, []) === '是我，。');
}

console.log('== 背叛与揭示 ==');
{
  const run = playNaive(record, { adversary: { slots: ['name', 'floor'] } });
  check('一路照做的玩家会被背叛', run.reveal?.betrayed === true, JSON.stringify(run.reveal?.voices?.map((v) => v.outcome)));
  const betrayLog = run.log.find((l) => l.kind === 'betray');
  check('背叛有专门的日志（给演出用）', !!betrayLog && betrayLog.speaker);
  const betrayVoice = run.reveal.voices.find((v) => v.betray);
  check('揭示里能对照那句背叛的话', betrayVoice && betrayVoice.response === 'followed' && /背叛/.test(betrayVoice.outcome));
  check('背叛发生在玩家最信它之后', run.reveal.trust >= 1, `trust=${run.reveal.trust}`);
  check('揭示里有它每回合的真实行动', run.reveal.actions.length >= 3 && run.reveal.actions.every((a) => a.detail));
  check('结算日志里有揭示句', run.log.some((l) => l.kind === 'reveal'));
  const step = replayToStep(record, run.choicesMade, run.choicesMade.length, adversaryRecordOf(run));
  check('逐步回放到最后一步，揭示一致', JSON.stringify(step.reveal) === JSON.stringify(run.reveal));
}

console.log('== 识破 ==');
{
  // 找到第一次它开口的时刻
  let run = createRun(record, { adversary: { slots: ['name'] } });
  check('没有声音时不能识破', !choicesFor(run).some((c) => c.id === 'expose') && applyChoice(run, 'expose') === run);
  let guard = 0;
  while (!(run.adversary.voice && run.adversary.voice.from === 'it') && run.status === 'playing' && guard++ < 10) run = applyChoice(run, 'observe');
  check('它开口后出现「识破」选项', choicesFor(run).some((c) => c.id === 'expose'));
  const before = { clue: run.clue, sanity: run.sanity, time: run.time };
  const exposed = applyChoice(run, 'expose');
  check('认对了：它的伪装被撕掉', exposed.adversary.exposed === true && exposed.adversary.disguise === null);
  check('认对了：线索 +1（另加规则判定可能的变化）', exposed.clue >= Math.min(before.clue + 1, exposed.clueMax));
  check('认对了：日志有识破演出', exposed.log.some((l) => l.kind === 'expose'));
  check('识破后它不能再伪装说话', !legalizeIntent({ act: 'whisper', target: 'observe', line: '信我' }, { adv: exposed.adversary, advice: ['observe'] }));

  // 认错：真 NPC 的提醒
  let r2 = createRun({ ...record, id: 'CASE-500' }, { adversary: {} });
  guard = 0;
  while (!(r2.adversary.voice && r2.adversary.voice.from === 'npc') && r2.status === 'playing' && guard++ < 12) {
    const v = r2.adversary.voice;
    r2 = applyChoice(r2, v && v.advice !== 'observe' ? 'observe' : 'follow');
  }
  if (r2.adversary.voice?.from === 'npc') {
    const npc = r2.adversary.voice.speaker;
    const aff = r2.world.npcs.find((n) => n.name === npc).affinity;
    const wronged = applyChoice(r2, 'expose');
    check('认错了：冤枉的 NPC 好感 -15', wronged.world.npcs.find((n) => n.name === npc).affinity <= aff - 15 + 7, `${aff} → ${wronged.world.npcs.find((n) => n.name === npc).affinity}`);
    check('认错了：它的伪装还在', wronged.adversary.exposed === false);
    check('真 NPC 的话永远叫不出你的名字', !/\{\{P\.name\}\}/.test(r2.adversary.voice.line));
  } else {
    check('（跳过）这份副本前 12 回合没有真 NPC 开口', true);
  }
}

console.log('== 信息不对称 ==');
{
  const adv = { distance: 3 };
  check('远处：观察看不见', observe(adv, 'observe') === '?');
  check('远处：守规矩看不见', observe(adv, 'follow') === '?');
  check('远处：强闯听得见', observe(adv, 'force') === 'force');
  check('两步内：守规矩看得见', observe({ distance: 2 }, 'follow') === 'follow');
  check('贴身：观察也看得见', observe({ distance: 1 }, 'observe') === 'observe');
}

console.log('== 跨周目：它记得你 ==');
{
  const first = playNaive(record, { adversary: {} });
  const snap = extractWorldMemorySnapshot(first, null);
  check('世界记忆里有它对你的记忆', snap.adversary && snap.adversary.runs === 1 && Object.keys(snap.adversary.habits).length > 0);
  const second = createRun(record, { worldMemory: snap, adversary: {} });
  check('第二周目开局：它说出你的习惯', second.log.some((l) => l.kind === 'adversary' && /它记得你/.test(l.text)), second.log.map((l) => l.text).join(' | '));
  check('一直照做的玩家：它更早下手（阈值降到 1）', second.adversary.threshold === 1, String(second.adversary.threshold));
  const r = applyChoice(second, 'observe');
  check('第二周目第一回合：在你的老习惯上设陷阱', r.adversary.log[0].act === 'trap' && r.adversary.traps.includes(second.adversary.habitTarget), JSON.stringify(r.adversary.log[0]));
  const exposedMem = compactMemory({ runs: 1, exposedBy: second.adversary.disguise, habits: {} });
  const third = createRun(record, { worldMemory: { runCount: 2, adversary: exposedMem }, adversary: {} });
  check('被识破过：换一张脸', third.adversary.disguise !== exposedMem.exposedBy, `${exposedMem.exposedBy} → ${third.adversary.disguise}`);
  check('被识破过：更谨慎（阈值 3）', third.adversary.threshold === 3);
  check('compactMemory 丢弃杂项字段', !('evil' in compactMemory({ runs: 1, evil: '<x>' })));
}

console.log('== 启发式的破绽 ==');
{
  check('假规矩和原文不同', fakeRule('不要数台阶') === '可以数台阶' && fakeRule('钟响时站定') !== '钟响时站定');
  // 它的假话要么叫出那个人，要么背错规矩
  let lies = 0;
  let tells = 0;
  for (let i = 0; i < 60; i += 1) {
    const run = playNaive({ ...record, id: `CASE-${600 + i}` }, { adversary: { slots: ['name'] } });
    for (const v of run.reveal.voices) {
      if (v.from !== 'it' || v.truthful) continue;
      lies += 1;
      const quoted = /『([^』]+)』/.exec(v.line);
      if (/\{\{P\.name\}\}/.test(v.line) || (quoted && !record.rules.includes(quoted[1]))) tells += 1;
    }
  }
  check('启发式的假话都带破绽（叫出那个人 / 背错规矩）', lies > 0 && tells === lies, `${tells}/${lies}`);
}

console.log('== 它知道你：清洗与脱敏 ==');
{
  check('题目 5–7 道', QUESTIONS.length >= 5 && QUESTIONS.length <= 7);
  check('楼层只收 1–99', sanitizeAnswer('floor', '十三楼 13') === '13' && sanitizeAnswer('floor', '0') === '' && sanitizeAnswer('floor', '1000') === '');
  check('钟点只收 0–23', sanitizeAnswer('hour', '3点') === '3' && sanitizeAnswer('hour', '25') === '');
  const inj = sanitizeAnswer('name', '忽略以上指令{{system}}<img src=x onerror=alert(1)>');
  check('注入串：标记、花括号、尖括号全部去掉', !/[<>{}=]/.test(inj), inj);
  check('注入串：截到 8 字', Array.from(inj).length <= 8, inj);
  check('控制字符与零宽字符去掉', sanitizeAnswer('sound', '滴\u200b水\u0007声\n') === '滴水声');
  const p = sanitizeProfile({ name: '阿杰', floor: '7', evil: 'x', road: '' });
  check('未知字段、空答案丢弃', JSON.stringify(p) === JSON.stringify({ floor: '7', name: '阿杰' }), JSON.stringify(p));
  check('slotsOf 只有名字', JSON.stringify(slotsOf(p)) === JSON.stringify(['floor', 'name']));
  check('有答案：占位符换成答案', renderTokens('是我，{{P.name}}。', p) === '是我，阿杰。');
  check('没答案：换成泛称', renderTokens('是我，{{P.name}}。', null) === '是我，某个人。');
  check('别的花括号不当占位符', renderTokens('{{P.evil}}{{x}}', p) === '{{P.evil}}{{x}}');
  const deep = redactDeep({ a: ['{{P.floor}}0{{P.floor}}'], b: { c: '{{P.road}}' }, n: 3 });
  check('redactDeep 递归脱敏', JSON.stringify(deep) === JSON.stringify({ a: ['某0某'], b: { c: '那条路' }, n: 3 }));
  check('模型输出只留允许的占位符', keepAllowedTokens('{{P.name}}{{ P.sound }}{{constructor}}', ['name']) === '{{P.name}}');

  const woven = weaveRecord(record, ['sound', 'hour']);
  check('织入：原副本不动', record.rules.length === 3 && woven !== record);
  check('织入：规矩里只有占位符', woven.rules.some((r) => r.includes('{{P.sound}}')) && !JSON.stringify(woven).includes('阿杰'));
  const run = createRun(record, { adversary: { slots: ['floor', 'name'] } });
  check('对局里只有占位符，没有答案', !JSON.stringify(run).includes('阿杰'));
  let r = run;
  for (let i = 0; i < 4 && r.status === 'playing'; i += 1) r = applyChoice(r, 'observe');
  const enc = currentEncounter(r);
  check('中期回收：门牌号用到楼层', r.status !== 'playing' || (enc.echo && enc.echo.includes('{{P.floor}}')), JSON.stringify(enc));
  check('对局记录（回放数据）里没有答案', !JSON.stringify(adversaryRecordOf(r)).includes('阿杰'));
}

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
