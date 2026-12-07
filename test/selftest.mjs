/**
 * selftest.mjs —— 无界面自检。不需要模型、不需要网络。
 *
 * 跑法：node test/selftest.mjs   或   npm test
 *
 * 覆盖的是"即使模型正常也可能出错"的那部分逻辑：
 * 参数默认值、维度落到提示词、模型输出校验、以及会导致副本无解的规则取反。
 */

import {
  DIMENSIONS,
  DIFFICULTIES,
  DEFAULT_DIFFICULTY,
  DEFAULTS,
  dimensionBrief,
  findDimension,
  findDifficulty,
  findGenre,
  genreBrief,
  difficultyForGenre,
  imageForPlace,
} from '../server/catalog.mjs';
import { buildUserPrompt, SYSTEM_PROMPT, systemPromptFor, buildSectionRegeneratePrompt, buildAiReviewPrompt, buildNpcInteractPrompt, REGENERATE_SECTIONS } from '../server/prompt.mjs';
import { extractJson, stripLeadingIndex, findMirroredRules, validateRecord, makeCaseId, salvageRecord, contentWarnings } from '../server/validate.mjs';
import { auditCaseRecord, deriveCaseStructureV2, extractWorldVault } from '../src/case-auditor.mjs';
import * as playEngine from '../src/play-engine.mjs';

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

/* ─────────────────────────────────────── 默认值与独立性 ─────────────── */

console.log('== 默认参数 ==');
{
  check('默认难度是新手·微恐', findDifficulty(DEFAULTS.difficulty).label === '新手·微恐', findDifficulty(DEFAULTS.difficulty).label);
  check('默认维度是现实层', findDimension(DEFAULTS.dimension).name === '现实层');
  check('DEFAULT_DIFFICULTY 与表单默认一致', DEFAULT_DIFFICULTY === DEFAULTS.difficulty);
}

console.log('== 维度与难度互相独立 ==');
{
  // 六种维度 × 四种难度必须都能组合，不能出现"新手被映射成低维度"
  let pairs = 0;
  let conflicts = 0;
  for (const dimension of DIMENSIONS) {
    for (const difficulty of DIFFICULTIES) {
      pairs += 1;
      const prompt = buildUserPrompt({
        dimension,
        difficulty,
        fear: '记忆与身份',
        task: '寻找遗失的钥匙',
        place: { name: '钟楼废墟', custom: false },
        size: '中型副本',
        style: '中式恐怖',
        type: '恐怖探索',
      });
      // 每个组合里，维度名与难度标签都要同时出现，且互不覆盖
      if (!prompt.includes(dimension.name) || !prompt.includes(difficulty.label)) conflicts += 1;
    }
  }
  check(`24 种维度×难度组合都能组装提示词`, pairs === 24 && conflicts === 0, `pairs=${pairs} conflicts=${conflicts}`);
}

console.log('== 维度字段完整 ==');
{
  const required = ['world', 'sense', 'law', 'clue', 'escape'];
  const missing = [];
  for (const dimension of DIMENSIONS) {
    for (const field of required) {
      if (!dimension[field] || String(dimension[field]).length < 6) missing.push(`${dimension.name}.${field}`);
    }
  }
  check('六个维度都带 world/sense/law/clue/escape', missing.length === 0, missing.join(', '));
  check('维度数量是 6', DIMENSIONS.length === 6, String(DIMENSIONS.length));
}

console.log('== 新题材目录与提示词 ==');
{
  const genres = genreBrief();
  check('三个题材都公开到元数据', genres.length === 3, String(genres.length));
  for (const id of ['urban_martial', 'cultivation']) {
    const genre = findGenre(id);
    const dimension = findDimension(genre.defaults.dimension);
    const difficulty = difficultyForGenre(findDifficulty('mild'), genre);
    const prompt = buildUserPrompt({
      genre,
      dimension,
      difficulty,
      fear: genre.defaults.source,
      task: genre.defaults.task,
      place: { name: genre.defaults.place, custom: false },
      size: '中型副本',
      style: genre.defaults.style,
      type: genre.defaults.type,
    });
    check(`${genre.name}默认维度属于本题材`, genre.dimensionIds.includes(dimension.id));
    check(`${genre.name}默认维度可以解析`, Boolean(dimension?.law && dimension?.clue && dimension?.escape));
    check(`${genre.name}核心机制进入用户提示词`, prompt.includes(genre.sourceEngines[genre.defaults.source]));
    check(`${genre.name}使用独立系统提示词`, systemPromptFor(genre) !== SYSTEM_PROMPT);
  }
  check('全部题材维度可供元数据使用', dimensionBrief().length === 11, String(dimensionBrief().length));
}

/* ─────────────────────────────────────── 维度真的进了提示词 ─────────── */

console.log('== 维度影响提示词 ==');
{
  const base = {
    difficulty: findDifficulty('mild'),
    fear: '空间与方向',
    task: '寻找失踪居民',
    place: { name: '地下长廊', custom: false },
    size: '中型副本',
    style: '中式恐怖',
    type: '恐怖探索',
  };
  const mirror = buildUserPrompt({ ...base, dimension: findDimension('mirror') });
  const dream = buildUserPrompt({ ...base, dimension: findDimension('dream') });

  check('镜像层把 law 写进提示词', mirror.includes(findDimension('mirror').law));
  check('梦境层把 law 写进提示词', dream.includes(findDimension('dream').law));
  check('两种维度的提示词不同', mirror !== dream);
  check('提示词要求维度不能只当标签', mirror.includes('不能只出现标签'));
}

/* ─────────────────────────────────────── 难度约束进提示词 ───────────── */

console.log('== 难度约束 ==');
{
  const input = {
    dimension: findDimension('reality'),
    difficulty: findDifficulty('mild'),
    fear: '信仰与仪式',
    task: '调查异常生态',
    place: { name: '荒弃校园', custom: false },
    size: '小型副本',
    style: '中式恐怖',
    type: '规则怪谈',
  };
  const prompt = buildUserPrompt(input);
  check('新手·微恐提示词禁止死亡倒计时', prompt.includes('死亡倒计时'));
  check('新手·微恐提示词禁止血腥', prompt.includes('血腥'));
  check('新手·微恐提示词禁止无解释惩罚', prompt.includes('没有任何提示就发生的惩罚'));
  check('提示词写明后果可挽回', prompt.includes('可挽回'));

  const nightmare = buildUserPrompt({ ...input, difficulty: findDifficulty('nightmare') });
  check('极致难度不写死亡倒计时禁令', !nightmare.includes('死亡倒计时'));
  check('极致难度允许低容错', nightmare.includes('容错极低'));
}

/* ─────────────────────────────────────── JSON 解析 ──────────────────── */

console.log('== JSON 解析 ==');
{
  check('剥 ```json 围栏', extractJson('```json\n{"a":1}\n```')?.a === 1);
  check('剥无语言围栏', extractJson('```\n{"a":2}\n```')?.a === 2);
  check('前后有废话时截取', extractJson('好的：\n{"b":3}\n希望喜欢')?.b === 3);
  check('非 JSON 返回 null', extractJson('完全没有结构') === null);
  check('非字符串返回 null', extractJson(null) === null);
}

/* ─────────────────────────────────────── 序号剥离 ───────────────────── */

console.log('== 序号剥离 ==');
{
  check('剥「1. 」', stripLeadingIndex('1. 钟响时先看值班簿') === '钟响时先看值班簿');
  check('剥「2、」', stripLeadingIndex('2、禁止回应') === '禁止回应');
  check('剥「R3：」', stripLeadingIndex('R3：沿着月光走') === '沿着月光走');
  check('剥「(4) 」', stripLeadingIndex('(4) 天亮前离开') === '天亮前离开');
  check('剥「5）」', stripLeadingIndex('5）不要回头') === '不要回头');
  check('无序号不动', stripLeadingIndex('必须全程留在最后一节车厢') === '必须全程留在最后一节车厢');
}

/* ─────────────────────────────────────── 规则取反闸门 ───────────────── */

console.log('== 规则取反闸门 ==');
{
  const mustCatch = [
    ['完全取反', ['乘坐旋转木马必须在第三个孩子处停车', '乘坐旋转木马禁止在第三个孩子处停车']],
    ['一具体一笼统', ['工牌必须挂在左胸', '工牌禁止挂在任何胸前位置']],
    ['反义动作', ['若旋转木马在第三个座位停下，请立刻上车', '若旋转木马在第三个座位停下，请立刻下车']],
  ];
  for (const [name, rules] of mustCatch) {
    check(`抓到 ${name}`, findMirroredRules(rules).length > 0, JSON.stringify(findMirroredRules(rules)));
  }

  const mustPass = [
    ['条件不同', ['白天必须打开值班室的门', '听见广播提示音之后禁止打开值班室的门']],
    ['主体不同', ['必须回答广播里的每一次点名', '听见有人叫你本名时必须保持沉默']],
    ['进门即锁门的陷阱', ['未支付代价者，严禁进入旋转木马区', '未支付代价者，一旦进入旋转木马区严禁离开']],
  ];
  for (const [name, rules] of mustPass) {
    check(`放过 ${name}`, findMirroredRules(rules).length === 0, JSON.stringify(findMirroredRules(rules)));
  }
}

/* ─────────────────────────────────────── 结果校验 ───────────────────── */

const goodRaw = {
  title: '十三分钟的回廊',
  intro:
    '你在午夜被派去钟楼核对值班簿。楼里没有别人，但每一层的钟都停在不同的时刻，' +
    '台阶上留着还没干的鞋印——鞋码和你一样。你手里只有一支笔和一张空白交接单。',
  place: '钟楼废墟',
  task: '在第一声钟响前把交接单填完并送回门厅',
  mechanism:
    '钟楼每十三分钟把走廊恢复成刚进门时的样子，包括你放下的东西和走过的痕迹。' +
    '只有窗边有月光的楼梯不会重置，因此它也是唯一能用来判断自己走了多久的参照。',
  rules: [
    '第一次钟响时先翻看值班簿，上面写的日期才是今天的真实日期。',
    '沿着窗边有月光的楼梯往下走，不要走中间那段。',
    '若在台阶上看到与自己相同的鞋印，先在交接单上记下它的位置再继续。',
    '不要在钟室里停留超过一个完整的十三分钟周期。',
  ],
  truth:
    '报时机关是老钟匠留下的，他每天靠它确认晚归的人有没有安全离开。' +
    '十三分钟的重置并不是困住人，而是把走错的路退回上一步——代价是你会忘掉这段时间里做过的事。',
  entities: [
    { name: '值夜人', form: '穿旧制服，帽檐压得很低看不清脸，只在整点出现', behavior: '沿环形楼梯巡视，遇人即停', tell: '影子比身体慢半拍' },
    { name: '刻字者', form: '无实体，只以刻痕出现', behavior: '每过一轮多刻一行，内容互相矛盾', tell: '最新一行笔迹最用力' },
  ],
  keyChoices: [
    { choice: '先核对值班簿，还是先去钟室', consequence: '核对会拿到真实日期，钟室则让你多循环一轮。' },
    { choice: '带走黄铜钥匙，还是留在原处', consequence: '带走能多开一次门；留下则报时机关此后不再为你响。' },
  ],
  reward: '一把黄铜钥匙、一张写有真实日期的手绘路线图',
  cost: '离开后你会忘掉这段回廊里的十三分钟，只记得一段很轻的钟声。',
  endings: [
    { title: '准点离场', condition: '在第二次钟响前核对完值班簿并从有月光的楼梯下行', text: '你推开门，街上的路灯刚好亮起。' },
    { title: '多出来的一轮', condition: '在钟室里停留超过一个完整周期', text: '旋律第三次响起时，你又站在门厅。' },
  ],
};

const mildInput = {
  dimension: findDimension('reality'),
  difficulty: findDifficulty('mild'),
  fear: '时间与因果',
  task: '寻找遗失的钥匙',
  place: { name: '钟楼废墟', custom: false },
  size: '中型副本',
  style: '中式恐怖',
  type: '恐怖探索',
};

console.log('== 结果校验 ==');
{
  const result = validateRecord(goodRaw, mildInput);
  check('完整结果通过', result.ok, result.ok ? '' : `${result.field}/${result.reason}`);
  if (result.ok) {
    check('归一出 7 个必填字段', ['title', 'intro', 'mechanism', 'truth', 'reward', 'cost', 'task'].every((k) => result.record[k]));
    check('规则 4 条', result.record.rules.length === 4, String(result.record.rules.length));
    check('关键选择 2 条', result.record.keyChoices.length === 2);
    check('结局 2 个', result.record.endings.length === 2);
    // 这条曾经是空的：校验器漏读 entities，生成结果里一个怪物都没有
    check('实体被保留下来', Array.isArray(result.record.entities) && result.record.entities.length === 2, String(result.record.entities?.length));
    check('实体带名字与形态', result.record.entities[0]?.name === '值夜人' && Boolean(result.record.entities[0]?.form));
    check('维度来自输入', result.record.dimension === '现实层');
    check('难度来自输入', result.record.difficulty === '微恐');
    check('封面图已挂上', result.record.image.includes('/assets/covers/'));
    check('标记来源为 model', result.record.source === 'model');
  }
}

console.log('== 拒绝不合格结果 ==');
{
  const cases = [
    ['缺标题', { ...goodRaw, title: '' }, 'title'],
    ['简介太短', { ...goodRaw, intro: '太短' }, 'intro'],
    ['缺运行机制', { ...goodRaw, mechanism: '' }, 'mechanism'],
    ['缺隐藏真相', { ...goodRaw, truth: '' }, 'truth'],
    ['缺收益', { ...goodRaw, reward: '' }, 'reward'],
    ['缺代价', { ...goodRaw, cost: '' }, 'cost'],
    ['规则太少', { ...goodRaw, rules: ['只有一条'] }, 'rules'],
    ['关键选择太少', { ...goodRaw, keyChoices: [{ choice: 'a', consequence: 'b' }] }, 'keyChoices'],
    ['结局太少', { ...goodRaw, endings: [{ title: 'a', condition: 'b' }] }, 'endings'],
    ['没有实体被拒', { ...goodRaw, entities: [] }, 'entities'],
    ['规则互相取反', { ...goodRaw, rules: ['必须在第二个路口左转', '禁止在第二个路口左转', '钟响时看值班簿'] }, 'rules'],
  ];
  for (const [name, raw, field] of cases) {
    const result = validateRecord(raw, mildInput);
    check(`${name}被拒`, result.ok === false && result.field === field, result.ok ? '竟然通过' : `${result.field}/${result.reason}`);
  }
  check('null 被拒', validateRecord(null, mildInput).ok === false);
  check('数组被拒', validateRecord([], mildInput).ok === false);
}

console.log('== 难度决定档案体量 ==');
{
  // 极致难度：规则 6-8、实体 3-4、抉择 3-4、结局 ≥3
  const hardInput = { ...mildInput, difficulty: findDifficulty('nightmare') };

  const mildShaped = validateRecord(goodRaw, hardInput);
  check('极致难度拒绝新手体量', mildShaped.ok === false, JSON.stringify(mildShaped.field));

  const hardRaw = {
    ...goodRaw,
    rules: ['一、听见钟声先看表', '二、不要跟着影子走', '三、钟室的门只开一次', '四、数清台阶再上楼', '五、看见第二个自己就闭眼', '六、天亮前不要出声'],
    entities: [
      ...goodRaw.entities,
      { name: '第三个', form: '只以影子出现，影子比人多一只脚', behavior: '跟着脚步的节奏移动', tell: '影子会比人先停' },
    ],
    keyChoices: [...goodRaw.keyChoices, { choice: '第三条路要不要走', consequence: '走了会失去一件随身物' }],
    endings: [...goodRaw.endings, { title: '第三种', condition: '选了第三条路', text: '你把随身物留在了门口，换回了名字。' }],
  };
  const hardOk = validateRecord(hardRaw, hardInput);
  check('按极致体量构造能通过', hardOk.ok, hardOk.ok ? '' : `${hardOk.field}/${hardOk.reason}`);

  const overStuffed = validateRecord(hardRaw, mildInput);
  check('新手难度拒绝 6 条规则', overStuffed.ok === false && overStuffed.field === 'rules', JSON.stringify(overStuffed.field));

  const twoEndings = validateRecord({ ...hardRaw, endings: hardRaw.endings.slice(0, 2) }, hardInput);
  check('极致难度下 2 个结局不够', twoEndings.ok === false && twoEndings.field === 'endings', JSON.stringify(twoEndings.field));

  const mildPrompt = buildUserPrompt({ ...mildInput });
  const hardPrompt = buildUserPrompt({ ...mildInput, difficulty: findDifficulty('nightmare') });
  check('提示词按难度给出规则区间', /入场规则：3-4 条/.test(mildPrompt) && /入场规则：6-8 条/.test(hardPrompt), '区间缺失');
  check('两种难度的提示词不同', mildPrompt !== hardPrompt);
}

console.log('== 档案编号稳定 ==');
{
  const a = makeCaseId(mildInput);
  const b = makeCaseId({ ...mildInput });
  const c = makeCaseId({ ...mildInput, dimension: findDimension('dream') });
  check('同参数同编号', a === b, `${a} vs ${b}`);
  check('换维度换编号', a !== c);
  check('编号格式 CASE-XXX', /^CASE-\d{3}$/.test(a), a);
}

console.log('== 封面图回落 ==');
{
  check('预设地点命中专属封面', imageForPlace('钟楼废墟') === '/assets/covers/clocktower.webp');
  const custom1 = imageForPlace('废弃医院');
  const custom2 = imageForPlace('废弃医院');
  check('自定义地点稳定复用同一张', custom1 === custom2, `${custom1} vs ${custom2}`);
  check('自定义地点也有图', Boolean(custom1));
}

console.log('== 模型改写地点时封面仍按用户所选 ==');
{
  // 实测踩到：用户选「荒弃校园」，模型把 place 写成「第十三中学」，
  // 封面就回落成了不相干的 market.svg。封面必须跟用户的选择走。
  const campusInput = { ...mildInput, place: { name: '荒弃校园', custom: false } };
  const result = validateRecord({ ...goodRaw, place: '第十三中学旧教学楼' }, campusInput);
  check('结果仍通过校验', result.ok, result.ok ? '' : `${result.field}/${result.reason}`);
  if (result.ok) {
    check('地点文字保留模型的更具体写法', result.record.place === '第十三中学旧教学楼', result.record.place);
    check('封面按用户所选的地点取', result.record.image === '/assets/covers/school-garden.webp', result.record.image);
  }
}

console.log('== 系统提示词自检 ==');
{
  check('系统提示要求自洽', SYSTEM_PROMPT.includes('前后必须自洽'));
  check('系统提示要求规则可推理', SYSTEM_PROMPT.includes('规则必须可推理'));
  check('系统提示要求多个结局', SYSTEM_PROMPT.includes('结局要多个'));
  check('系统提示声明维度四个作用', SYSTEM_PROMPT.includes('地点在这个层级里看起来有什么不同'));
  check('结构里含 keyChoices 与 endings', SYSTEM_PROMPT.includes('"keyChoices"') && SYSTEM_PROMPT.includes('"endings"'));

  /**
   * 提示词与校验器必须对齐。
   *
   * 这条是补上来的：曾经给校验器加了「必须有实体」，
   * 却忘了把 entities 写进提示词的结构里，结果模型根本不知道要写，
   * 每次生成都判不合格。这类"两边不一致"的错，只有对着比才查得出来。
   */
  const requiredByValidator = [
    'title',
    'intro',
    'place',
    'task',
    'mechanism',
    'rules',
    'entities',
    'truth',
    'keyChoices',
    'reward',
    'cost',
    'endings',
  ];
  const missing = requiredByValidator.filter((field) => !SYSTEM_PROMPT.includes(`"${field}"`));
  check('提示词结构覆盖校验器要求的全部字段', missing.length === 0, `缺少 ${missing.join(', ')}`);
}

console.log('== 兜底修正只截断、不编造 ==');
{
  const base = {
    title: '钟楼的回声副本',
    intro: 'x'.repeat(80),
    place: '钟楼废墟',
    task: '在第一声钟响前把交接单填完',
    mechanism: 'm'.repeat(50),
    truth: 'y'.repeat(40),
    reward: '一盏旧灯',
    cost: '忘掉这十三分钟',
    entities: [{ name: '值夜人', form: '穿旧制服' }],
    keyChoices: [
      { choice: '先看值班簿还是先去钟室', consequence: '先看能拿到真实日期' },
      { choice: '带走钥匙还是留在原处', consequence: '带走能多开一次门' },
    ],
    endings: [
      { title: '准点离场', condition: '第二次钟响前下楼', text: '你推开门，路灯刚好亮起。' },
      { title: '多出来的一轮', condition: '在钟室停留过久', text: '钟声第三次响起。' },
    ],
  };

  // 轻恐上限 4 条规则：5 条应被截断
  const tooMany = { ...base, rules: ['一、听见钟声先看表', '二、不要跟着影子走', '三、钟室的门只开一次', '四、数清台阶再上楼', '五、天亮前不要出声'] };
  check('超量规则本身校验不过', validateRecord(tooMany, mildInput).reason === 'too-many');
  const fixed = salvageRecord(tooMany, mildInput);
  check('超量规则能被修正', Array.isArray(fixed?.notes) && fixed.notes.length > 0, JSON.stringify(fixed?.notes));
  check('修正后能通过校验', fixed ? validateRecord(fixed.raw, mildInput).ok : false);
  check('修正只截断不增内容', fixed?.raw?.rules?.length === 4, String(fixed?.raw?.rules?.length));

  // 镜像规则：去掉一条后仍够 3 条，应该修
  const mirrored = {
    ...base,
    rules: [
      '一、若旋转木马在第三个座位停下，请立刻上车',
      '二、若旋转木马在第三个座位停下，请立刻下车',
      '三、天亮前不要回头',
      '四、听见钟声先看表',
    ],
  };
  const mirroredFixed = salvageRecord(mirrored, mildInput);
  check('镜像规则能被去掉', (mirroredFixed?.raw?.rules || []).length === 3, String(mirroredFixed?.raw?.rules?.length));
  check('去掉镜像后能通过', mirroredFixed ? validateRecord(mirroredFixed.raw, mildInput).ok : false);

  // 内容不足不修：这是造假，不是修正
  const tooFew = { ...base, rules: ['只有一个规则'] };
  check('规则太少不修', salvageRecord(tooFew, mildInput) === null);
  const shortIntro = { ...base, rules: base.rules || tooMany.rules.slice(0, 3), intro: '太短' };
  check('简介太短不修', salvageRecord(shortIntro, mildInput) === null);
  check('本来合格就不需要修', salvageRecord({ ...base, rules: tooMany.rules.slice(0, 4) }, mildInput) === null);
}

console.log('== 内容自检（扣题）==');
{
  const tied = {
    intro: '你站在钟楼废墟前，每一层的钟都停在不同的时刻。',
    mechanism: '钟楼每十三分钟把走廊恢复成刚进门时的样子。',
    rules: ['第一次钟响时先翻看值班簿', '沿着有月光的楼梯往下走', '不要在钟室里停留超过一个完整周期'],
    endings: [
      { title: '准点离场', condition: '照做完三条规矩、看清线索后从有月光的楼梯下行' },
      { title: '多出来的一轮', condition: '没有看清线索就冒进，在钟室里停留超过一个完整周期' },
    ],
    entities: [{ name: '值夜人', form: '沿钟楼环形楼梯巡视', behavior: '遇人即停' }],
  };
  check('扣题的副本没有警告', contentWarnings(tied).length === 0, JSON.stringify(contentWarnings(tied)));

  const detached = {
    mechanism: '这里的海面每天涨潮两次。',
    rules: ['不要数货架上的关东煮', '听见门铃时先看表'],
    endings: [{ title: '下班', condition: '走到对面街口打一辆车回家' }],
    entities: [{ name: '看海的老人', form: '坐在防波堤上看远处', behavior: '每天同一时刻出现' }],
  };
  const warns = contentWarnings(detached);
  check('结局与规则脱节能被发现', warns.some((w) => w.field === 'endings' && w.kind === 'detached'), JSON.stringify(warns));
  check('只报有据可依的一类问题', warns.every((w) => w.field === 'endings'), JSON.stringify(warns));

  // 部分结局脱节时只报具体是哪几个
  const partial = {
    ...tied,
    endings: [...tied.endings, { title: '走错了', condition: '走到对面街口打一辆车回家' }],
  };
  const partialWarn = contentWarnings(partial);
  check('部分脱节指名道姓', partialWarn.some((w) => w.message.includes('走错了')), JSON.stringify(partialWarn));

  // 真实产物回归：最佳结局写成"按规则…"这类总结句时不该误报
  const realSample = {
    rules: [
      '校门口公告栏只张贴三张通知，若有第四张请勿理会',
      '进入办公室前确认桌面日历年份是 1998 年',
      '若在走廊听见广播重播立刻闭眼默数十秒',
      '离开时若被保安询问几点了请指手表',
    ],
    endings: [
      { title: '修正的终曲', condition: '按规则修正所有时间锚点并成功带出钥匙' },
      { title: '循环的囚徒', condition: '忽略广播重播或确认了错误的日期并带走了物品' },
    ],
  };
  check('真模型样本不误报', contentWarnings(realSample).length === 0, JSON.stringify(contentWarnings(realSample)));
  // 没有结局/规则时不该崩，也不该乱报
  check('空记录不崩', Array.isArray(contentWarnings({})) && contentWarnings({}).length === 0, '崩了');
  check('null 不崩', Array.isArray(contentWarnings(null)), '崩了');
}
console.log('== 续作上下文 ==');
{
  const input = { ...mildInput };
  const plain = buildUserPrompt(input);
  check('普通生成没有续作段', !/续作：接上前一份档案/.test(plain));

  const withSeries = buildUserPrompt({
    ...input,
    series: { title: '钟楼残响', place: '钟楼废墟', entities: ['值夜人'], hook: '真实的日期从未被人看到' },
  });
  check('续作写进提示词', /续作：接上前一份档案/.test(withSeries));
  check('续作带上地名', withSeries.includes('钟楼废墟'));
  check('续作带上实体名', withSeries.includes('值夜人'));
  check('续作带上悬念', withSeries.includes('真实的日期从未被人看到'));
  check('要求写新机制而不是复述', /不要复述前作/.test(withSeries));

  // 空 series 不该产生多余段落
  check('空续作不产生段落', !/续作/.test(buildUserPrompt({ ...input, series: { title: '', place: '', entities: [], hook: '' } })));
}
console.log('== 每日副本的跨天边界 ==');
{
  const { beijingDayKey, msUntilNextBeijingMidnight } = await import('../server/daykey.mjs');
  check('UTC 15:59:59 还是当天', beijingDayKey(Date.UTC(2026, 11, 6, 15, 59, 59)) === '2026-12-06', beijingDayKey(Date.UTC(2026, 11, 6, 15, 59, 59)));
  check('UTC 16:00:00 进入次日', beijingDayKey(Date.UTC(2026, 11, 6, 16, 0, 0)) === '2026-12-07', beijingDayKey(Date.UTC(2026, 11, 6, 16, 0, 0)));
  check('UTC 00:00 是北京当天', beijingDayKey(Date.UTC(2026, 11, 6, 0, 0, 0)) === '2026-12-06', beijingDayKey(Date.UTC(2026, 11, 6, 0, 0, 0)));
  check('跨年的边界', beijingDayKey(Date.UTC(2026, 11, 31, 16, 0, 0)) === '2027-01-01', beijingDayKey(Date.UTC(2026, 11, 31, 16, 0, 0)));
  check('闰年 2 月 29 日', beijingDayKey(Date.UTC(2028, 1, 29, 4, 0, 0)) === '2028-02-29', beijingDayKey(Date.UTC(2028, 1, 29, 4, 0, 0)));

  // 距下一个零点的倒计时：零点前 60 秒 → 约 60 秒；刚好零点 → 一整天
  const before = msUntilNextBeijingMidnight(Date.UTC(2026, 11, 6, 15, 59, 0));
  check('零点前 60 秒倒计时正确', Math.abs(before - 60000) < 1000, String(before));
  const atMidnight = msUntilNextBeijingMidnight(Date.UTC(2026, 11, 6, 16, 0, 0));
  check('刚好零点返回一整天', atMidnight === 86400000, String(atMidnight));

  // 类型健壮性：Date 对象与非法值
  check('接受 Date 对象', beijingDayKey(new Date(Date.UTC(2026, 11, 6, 16, 0, 0))) === '2026-12-07');
  let threw = false;
  try { beijingDayKey('not-a-date'); } catch { threw = true; }
  check('非法输入抛错而不是静默返回错日期', threw === true);
}
console.log('== 结局信号：引擎与服务端同一张表 ==');
{
  const { endingMatchScore } = await import('../src/play-engine.mjs');
  const { hasPlayableSignal } = await import('../server/validate.mjs');

  const baseRun = {
    record: { rules: ['a', 'b'], endings: [] },
    status: 'playing',
    clue: 0,
    ruleCursor: 0,
    stance: 0,
    cost: 0,
    items: [],
    sanity: 10,
    time: 10,
  };

  // 五组信号互斥，所以要各自造一局来对
  const cases = [
    ['规矩', { ...baseRun, ruleCursor: 2 }, '照做完两条规矩后离开'],
    ['线索', { ...baseRun, clue: 5 }, '看清线索再下楼'],
    ['冒进', { ...baseRun, stance: -1 }, '冒进闯进钟室'],
    ['稳妥', { ...baseRun, stance: 1, cost: 0 }, '全程稳妥，一步没赌'],
    ['道具', { ...baseRun, items: [{ name: 'x' }] }, '带着残片离开'],
  ];
  for (const [name, run, condition] of cases) {
    const engine = endingMatchScore({ condition }, run) > 0;
    const server = hasPlayableSignal(condition);
    check(`${name}信号两边一致`, engine === true && server === true, `engine=${engine} server=${server}`);
  }

  const plain = '第二次钟响前核对完值班簿';
  check(
    '没有信号时两边都判否',
    endingMatchScore({ condition: plain }, baseRun) === 0 && hasPlayableSignal(plain) === false
  );
  check('否定句也算可判定', hasPlayableSignal('没有看清规则就离开') === true);
}
console.log('== 套话检测 ==');
{
  const { clichesIn, CLICHE_PHRASES } = await import('../server/validate.mjs');
  const mkRecord = (intro, form) => ({
    intro,
    mechanism: '每到整点，墙上的钟慢三秒。',
    truth: '钟是老钟匠留下的。',
    entities: [{ name: '值夜人', form, behavior: '沿楼梯巡视', tell: '影子慢半拍' }],
    endings: [{ title: '好', condition: '照做规矩后离开', text: '你推开门。' }],
  });

  check('干净文本没有套话', clichesIn(mkRecord('你收到一张挂号单，编号 9527。', '穿旧制服，帽檐压得很低')).length === 0);
  check('命中一个套话', clichesIn(mkRecord('走廊里灯光忽明忽暗。', 'f')).join(',') === '忽明忽暗');
  check(
    '命中的套话会去重列出',
    clichesIn(mkRecord('你头痛欲裂，这里静得可怕。', '帽檐下没有五官')).length === 3,
    JSON.stringify(clichesIn(mkRecord('你头痛欲裂，这里静得可怕。', '帽檐下没有五官')))
  );
  check('黑名单非空', CLICHE_PHRASES.length >= 5, String(CLICHE_PHRASES.length));

  const noisy = {
    intro: '走廊里灯光忽明忽暗，你头痛欲裂。',
    mechanism: '每到整点，墙上的钟慢三秒。',
    truth: '钟是老钟匠留下的。',
    rules: ['照做规矩 a', '看清线索 b'],
    entities: [{ name: 'e', form: 'f', behavior: 'b', tell: 't' }],
    endings: [{ title: '好', condition: '照做规矩后离开', text: '你推开门。' }],
  };
  const ws = contentWarnings(noisy);
  check('套话会进内容自检', ws.some((w) => w.kind === 'cliche'), JSON.stringify(ws.map((w) => w.kind)));
  check('套话警告说清是哪些词', ws.find((w) => w.kind === 'cliche')?.message.includes('忽明忽暗'), String(ws.find((w) => w.kind === 'cliche')?.message));

  // 阈值改回"一个就报"：提示词禁了这些词，命中一个也是违反
  const single = {
    intro: '走廊里灯光忽明忽暗。',
    mechanism: '每到整点，墙上的钟慢三秒。',
    truth: '钟是老钟匠留下的。',
    rules: ['照做规矩 a', '看清线索 b'],
    entities: [{ name: 'e', form: 'f', behavior: 'b', tell: 't' }],
    endings: [{ title: '好', condition: '照做规矩后离开', text: '你推开门。' }],
  };
  check('只中一个套话也提示', contentWarnings(single).some((w) => w.kind === 'cliche'), JSON.stringify(contentWarnings(single).map((w) => w.kind)));
}
console.log('== 提示词里的写作约束 ==');
{
  const { SYSTEM_PROMPT } = await import('../server/prompt.mjs');
  check('禁排比与反转句式', SYSTEM_PROMPT.includes('排比堆砌') && SYSTEM_PROMPT.includes('不是 X，只有 Y'));
  check('有套话词表', SYSTEM_PROMPT.includes('头痛欲裂') && SYSTEM_PROMPT.includes('诡异的微笑'));
  check('难度越高越克制', SYSTEM_PROMPT.includes('难度越高越要克制'));
  check('解释要落在世界内部', SYSTEM_PROMPT.includes('解释要落在世界内部'));
  check('禁外部科幻解释', SYSTEM_PROMPT.includes('外星文明') && SYSTEM_PROMPT.includes('数据流'));
  check('禁引用规矩编号', SYSTEM_PROMPT.includes('引用规矩不要写编号'));
}
console.log('== 创作输出（细纲 / TRPG 手卡 / 云章包）==');
{
  const { buildCreatorExport, buildSeriesCreatorExport, buildNovelOutlineMarkdown, buildTrpgHandoutMarkdown, buildYuncaiStoryPack } = await import(
    '../src/creator-export.mjs'
  );
  const samples = [
    { genre: 'horror', title: '钟楼残响', place: '钟楼废墟', dimension: '时间夹层', ruleWord: '异常规矩' },
    { genre: 'urban_martial', title: '第七号武馆试炼', place: '第七号训练场', dimension: '武道秘境', ruleWord: '武道法则' },
    { genre: 'cultivation', title: '青崖外门功法试', place: '云海试剑台', dimension: '宗门洞天', ruleWord: '宗门戒律' },
  ];
  for (const s of samples) {
    const rec = {
      id: 'CASE-888',
      genre: s.genre,
      title: s.title,
      place: s.place,
      dimension: s.dimension,
      style: '古典仙侠',
      difficulty: '微恐',
      size: '中型副本',
      intro: '一段完整的开场情境描写。',
      task: '查明真相并全身而退',
      fear: '因果反噬',
      mechanism: '规则按周期运转。',
      truth: '一切源于旧年契约。',
      rules: ['规则一：不要回头', '规则二：核对刻度', '规则三：守住本心'],
      entities: [{ name: '外门执事', form: '灰袍持牌', behavior: '巡查试炼', tell: '令牌缺角' }],
      keyChoices: ['选择顺从还是反问', '选择带走还是封存'],
      endings: [{ title: '破局而出', condition: '守住规则并看清真相', text: '你稳步离开。' }],
      reward: '古玉一枚',
      cost: '因果缠身',
    };
    const outline = buildNovelOutlineMarkdown(rec);
    check(`${s.genre} 细纲含 5 章与题材术语`, outline.includes('### 第 5 章：') && outline.includes(s.ruleWord) && !outline.includes('undefined'));
    const trpg = buildTrpgHandoutMarkdown(rec);
    check(`${s.genre} TRPG 手卡隔离公开区与机密区`, trpg.includes('[HANDOUT]') && trpg.includes('[GM-ONLY]') && trpg.includes('外门执事'));
    const pack = buildYuncaiStoryPack(rec, { scene: 'https://horror.yuncai.site/media/k/scene', 'entity-0': 'https://horror.yuncai.site/media/k/entity-0' });
    check(
      `${s.genre} 云章包结构与配图完整`,
      pack.format === 'yuncai-story-pack/v1' &&
        pack.chapters.length === 5 &&
        pack.characters[0]?.imageUrl.endsWith('/entity-0') &&
        pack.storyboardPrompts[0]?.imageUrl.endsWith('/scene')
    );
    const wrapped = buildCreatorExport('yuncai-pack', rec, {});
    check(`${s.genre} 分发器返回合法 JSON`, wrapped.filename.endsWith('.json') && JSON.parse(wrapped.content).format === 'yuncai-story-pack/v1');
  }
  const s1 = { id: 'CASE-1', genre: 'cultivation', title: '青崖卷一', place: '试剑台', dimension: '宗门洞天', rules: ['规矩甲'], entities: [{ name: '执事' }], endings: [{ title: '破境' }] };
  const s2 = { id: 'CASE-2', genre: 'cultivation', title: '青崖卷二', place: '古遗迹', dimension: '上古遗境', rules: ['规矩乙'], entities: [{ name: '执事' }, { name: '剑灵' }], endings: [{ title: '飞升' }] };
  const seriesPack = buildSeriesCreatorExport('yuncai-pack', [s1, s2], {});
  const seriesParsed = JSON.parse(seriesPack.content);
  check('系列云章包合并 10 章且去重角色', seriesParsed.chapters.length === 10 && seriesParsed.characters.length === 2);
  const seriesOutline = buildSeriesCreatorExport('novel-outline', [s1, s2], {});
  check('系列总纲含第 1 卷与第 2 卷', seriesOutline.content.includes('第 1 卷') && seriesOutline.content.includes('第 2 卷'));
}

console.log('== V2 质量审查、4 角色模拟通关、结构派生与世界观资产库 ==');
{
  const report = auditCaseRecord(goodRaw, playEngine);
  check('质量审查返回 0-100 分与评级', typeof report.score === 'number' && report.score >= 80 && ['S', 'A', 'B', 'C'].includes(report.grade), `${report.grade}/${report.score}`);
  check('质量审查含 7 项逻辑检查', Array.isArray(report.checks) && report.checks.length === 7, String(report.checks?.length));
  check('质量审查跑完 4 类模拟玩家', Array.isArray(report.simulations) && report.simulations.length === 4, String(report.simulations?.length));
  check('模拟玩家至少覆盖 1 个可达结局', report.reachableEndings.length >= 1 && report.totalEndings === 2);

  const weakRec = {
    ...goodRaw,
    rules: ['只有一条规则'],
    entities: [{ name: '空壳', form: '无', behavior: '无', tell: '' }],
    keyChoices: [],
    endings: [{ title: '唯一结局', condition: '无', text: '无' }],
  };
  const weakReport = auditCaseRecord(weakRec, playEngine);
  check('残缺副本被质量审查扣分并列出问题', weakReport.score < report.score && weakReport.issues.length >= 3, `${weakReport.score}/${weakReport.issues.length}`);

  const v2 = deriveCaseStructureV2(goodRaw);
  check('V2 派生 4 个地点节点', Array.isArray(v2.locations) && v2.locations.length === 4);
  check('V2 派生 5 阶段时间线', Array.isArray(v2.timeline) && v2.timeline.length === 5);
  check('V2 派生 4 步线索依赖链', Array.isArray(v2.clues) && v2.clues.length === 4);

  const vault = extractWorldVault([
    { ...goodRaw, genre: 'horror' },
    { ...goodRaw, title: '钟楼续章', genre: 'horror', reward: '老怀表' },
    { title: '青崖试炼', genre: 'cultivation', place: '试剑台', mechanism: '剑气共鸣', rules: ['不许背对剑碑'], entities: [{ name: '外门执事', form: '灰袍' }], reward: '古玉' },
  ]);
  check('世界观资产库去重地点与实体', vault.places.length === 2 && vault.entities.length === 3, `${vault.places.length}/${vault.entities.length}`);
  check('世界观资产库收录规则机制与道具遗产', vault.rules.length === 2 && vault.artifacts.length === 3, `${vault.rules.length}/${vault.artifacts.length}`);

  // V2.5 原生 V2 字段、局部重生成提示词、独立审查 Agent 提示词
  const withV2 = validateRecord(
    {
      ...goodRaw,
      locations: [{ id: 'loc-1', name: '门厅', access: '初始', links: ['钟室'], note: '墙上挂着值班簿' }],
      timeline: [{ phase: '初始阶段', title: '核对簿子', event: '推门进入钟楼' }],
      clues: [{ step: '01', source: '值班簿', find: '日期停在昨晚', leadsTo: '发现十三分钟循环' }],
    },
    mildInput
  );
  check('校验器保留并规范化原生 V2 locations/timeline/clues', withV2.ok && withV2.record.locations?.length === 1 && withV2.record.timeline?.length === 1 && withV2.record.clues?.length === 1);
  check('系统提示词包含 V2 结构字段要求', SYSTEM_PROMPT.includes('"locations"') && SYSTEM_PROMPT.includes('"timeline"') && SYSTEM_PROMPT.includes('"clues"'));
  const secPrompt = buildSectionRegeneratePrompt(goodRaw, 'rules', '让规则更隐晦');
  check('单模块重生成提示词含目标模块与创作者指令', Object.keys(REGENERATE_SECTIONS).length === 5 && secPrompt.system.includes('核心入场规则') && secPrompt.user.includes('让规则更隐晦'));
  const revPrompt = buildAiReviewPrompt(goodRaw, report);
  check('独立 AI 审查 Agent 提示词含 5 维评分与模拟通关摘要', revPrompt.system.includes('规则合理性') && revPrompt.system.includes('创意独特性') && revPrompt.user.includes('普通探索型'));

  // V3.0 动态世界时钟、NPC 记忆与跨周目继承
  let wRun = playEngine.createRun(goodRaw);
  check('V3 开局初始化世界时钟、势力好感与 NPC 状态', wRun.world?.runCount === 1 && wRun.world?.clock?.phaseIndex === 0 && wRun.world?.npcs?.length === 2);
  wRun = playEngine.applyChoice(wRun, 'observe');
  wRun = playEngine.applyChoice(wRun, 'observe');
  check('V3 回合推进触发世界时钟阶段切换与 NPC 好感记录', wRun.world.clock.phaseIndex >= 1 && wRun.world.npcs[0].memories.length >= 1 && wRun.world.faction.standing > 0);
  wRun = playEngine.applyNpcInteraction(wRun, '值夜人', { reply: '他微微颔首。', attitudeDelta: 12, memorySnippet: '玩家主动示好', clueHint: '留意影子的延迟' });
  check('V3 NPC 实时交涉更新态度、记忆并可奖励线索', wRun.world.npcs[0].affinity >= 12 && wRun.world.npcs[0].interactions === 1 && wRun.world.npcs[0].memories.includes('玩家主动示好'));
  const snap = playEngine.extractWorldMemorySnapshot(wRun, null);
  const run2 = playEngine.createRun(goodRaw, { worldMemory: snap });
  check('V3 第 2 周目继承 NPC 记忆并写入开局回调日志', run2.world.runCount === 2 && run2.world.npcs[0].memories.includes('玩家主动示好') && run2.log.some((l) => l.kind === 'memory'));
  const npcPrompt = buildNpcInteractPrompt(goodRaw, run2.world.npcs[0], run2.world.clock, run2.world.faction, '表明善意');
  check('V3 NPC 神经符号交涉提示词注入硬性态度与跨周目记忆', npcPrompt.user.includes('硬性状态') && npcPrompt.user.includes('玩家主动示好'));
}

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);









