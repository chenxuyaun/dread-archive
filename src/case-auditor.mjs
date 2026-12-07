/**
 * case-auditor.mjs —— 歧路档案 V2.0 质量自动审核、4 类模拟玩家通关测试、
 * V2 结构化推演（地图/时间线/线索链）与世界观资产库抽取（零依赖纯函数）。
 *
 * 与 play-engine.mjs 同构：前后端与单元测试共用，零额外模型消耗，毫秒级确定性验证。
 */

const SIGNAL_WORDS = [
  '规矩', '规则', '照做', '遵循', '遵守', '按战术', '招式', '功法', '法则',
  '线索', '看清', '真相', '查明', '情报', '悟出', '阵眼',
  '冒进', '强闯', '违背', '破坏', '无视', '冲动',
  '稳妥', '谨慎', '保守', '撤离', '离开',
  '道具', '物件', '残片', '随身', '法器', '灵物', '战利品',
];

const CLICHES = [
  '头痛欲裂', '忽明忽暗', '静得可怕', '诡异的微笑', '没有五官',
  '坠入深渊', '刺破浓雾', '像是有人在计算', '空气凝固', '脊背发凉',
];

function safeArr(v) {
  return Array.isArray(v) ? v.filter(Boolean) : [];
}

function hasVerifiableSignal(condition = '') {
  const text = String(condition || '');
  return SIGNAL_WORDS.some((w) => text.includes(w));
}

function pickChoiceByPersona(persona, run, options) {
  const ids = options.map((o) => o.id);
  const pick = (...preferred) => preferred.find((id) => ids.includes(id)) || ids[0];

  if (persona === 'explorer') {
    // 普通探索型：前期观察，中后期稳妥推进
    return run.turn % 2 === 0 ? pick('observe', 'careful', 'follow', 'force') : pick('follow', 'careful', 'observe', 'force');
  }
  if (persona === 'cautious') {
    // 谨慎推理型：优先攒满线索再守规矩
    if (run.clue < (run.clueMax || 4)) return pick('observe', 'careful', 'follow', 'force');
    return pick('follow', 'careful', 'observe', 'force');
  }
  if (persona === 'risk') {
    // 冒险规则党：优先强闯冒进
    return pick('bold', 'force', 'follow', 'observe');
  }
  // 漏洞猎手：交替极限试探（前 2 步观察，接着强闯，残血转保守）
  if (run.turn < 2) return pick('observe', 'bold', 'force', 'follow');
  if (run.sanity <= 2) return pick('careful', 'follow', 'observe', 'force');
  return run.turn % 2 === 1 ? pick('bold', 'force', 'observe', 'follow') : pick('observe', 'careful', 'follow', 'force');
}

function runSimulatedPersona(record, playEngine, persona, label) {
  let run = playEngine.createRun(record);
  let guard = 0;
  while (run.status === 'playing' && guard < 24) {
    const options = playEngine.choicesFor(run);
    if (!options.length) break;
    const chosen = pickChoiceByPersona(persona, run, options);
    run = playEngine.applyChoice(run, chosen);
    guard += 1;
  }
  return {
    persona,
    label,
    status: run.status,
    turns: run.turn,
    endingKind: run.endingKind || run.ending?.kind || 'unknown',
    endingTitle: run.ending?.title || '未结算',
    clue: run.clue,
    sanity: run.sanity,
    survived: (run.endingKind || run.ending?.kind) === 'best' || (run.endingKind || run.ending?.kind) === 'normal',
  };
}

/**
 * 副本质量自动审核 + 4 类模拟玩家自动通关测试。
 */
export function auditCaseRecord(record, playEngine = null) {
  const rules = safeArr(record?.rules);
  const entities = safeArr(record?.entities);
  const choices = safeArr(record?.keyChoices);
  const endings = safeArr(record?.endings);
  const issues = [];
  const checks = [];

  // 1. 规则合理性
  const uniqueRules = new Set(rules.map((r) => String(r).trim()));
  const ruleOk = rules.length >= 3 && uniqueRules.size === rules.length;
  checks.push({ id: 'rules', label: '规则合理性', ok: ruleOk, detail: `${rules.length} 条规则（无重复）` });
  if (!ruleOk) issues.push(rules.length < 3 ? '入场规则少于 3 条，推演空间偏薄。' : '存在完全重复的规则条目。');

  // 2. 线索与机制
  const mechLen = String(record?.mechanism || '').trim().length;
  const truthLen = String(record?.truth || '').trim().length;
  const mechOk = mechLen >= 25 && truthLen >= 20;
  checks.push({ id: 'mechanism', label: '机制与真相', ok: mechOk, detail: mechOk ? '底层机制与真相闭环' : '机制或真相偏短' });
  if (!mechOk) issues.push('运行机制或隐藏真相描写过短，玩家难以从现象反推因果。');

  // 3. 实体完整度
  const richEntities = entities.filter((e) => e?.name && (e.form || e.behavior) && e.tell);
  const entityOk = entities.length >= 1 && richEntities.length === entities.length;
  checks.push({ id: 'entities', label: '实体破绽完整', ok: entityOk, detail: `${richEntities.length}/${entities.length} 个带完整破绽` });
  if (!entityOk) issues.push('部分实体缺少外形、行为或破绽线索，试玩时缺乏反制依据。');

  // 4. 选择有效性
  const choiceOk = choices.length >= 2;
  checks.push({ id: 'choices', label: '关键抉择', ok: choiceOk, detail: `${choices.length} 个分叉抉择` });
  if (!choiceOk) issues.push('关键抉择不足 2 条，路线分叉感偏弱。');

  // 5. 结局可达信号
  const signaledEndings = endings.filter((e) => hasVerifiableSignal(e?.condition));
  const endingOk = endings.length >= 2 && signaledEndings.length >= Math.max(1, endings.length - 1);
  checks.push({ id: 'endings', label: '结局条件可判定', ok: endingOk, detail: `${signaledEndings.length}/${endings.length} 个含可判定信号` });
  if (!endingOk) issues.push('部分结局条件缺少可判定试玩信号（如规矩/线索/冒进/稳妥/道具），试玩难以精准触发。');

  // 6. 文风与套话检测
  const fullText = [record?.intro, record?.mechanism, record?.truth, ...rules].join(' ');
  const hitCliches = CLICHES.filter((c) => fullText.includes(c));
  const styleOk = hitCliches.length === 0;
  checks.push({ id: 'style', label: '文风去套话', ok: styleOk, detail: styleOk ? '未命中高频套话' : `命中：${hitCliches.join('、')}` });
  if (!styleOk) issues.push(`文本命中套话词：${hitCliches.join('、')}，建议改为具体可观察细节。`);

  // 4 类模拟玩家自动测试
  let simulations = [];
  if (playEngine && typeof playEngine.createRun === 'function') {
    const personas = [
      ['explorer', '普通探索型'],
      ['cautious', '谨慎推理型'],
      ['risk', '冒险规则党'],
      ['exploiter', '漏洞猎手'],
    ];
    simulations = personas.map(([id, label]) => runSimulatedPersona(record, playEngine, id, label));
    const anyPass = simulations.some((s) => s.survived);
    checks.push({
      id: 'playtest',
      label: '模拟通关验证',
      ok: anyPass,
      detail: anyPass ? `${simulations.filter((s) => s.survived).length}/4 类玩家成功通关` : '4 类模拟玩家均未通关',
    });
    if (!anyPass) issues.push('4 类模拟玩家均未能通关，请检查规则压力或结局条件是否过严。');
  }

  const reachableSet = new Set(simulations.map((s) => s.endingTitle).filter(Boolean));
  const passedCount = checks.filter((c) => c.ok).length;
  const score = Math.round((passedCount / Math.max(1, checks.length)) * 100);
  const grade = score >= 90 ? 'S' : score >= 75 ? 'A' : score >= 60 ? 'B' : 'C';

  return {
    score,
    grade,
    checks,
    issues,
    simulations,
    reachableEndings: Array.from(reachableSet),
    totalEndings: endings.length,
    coveragePct: endings.length ? Math.min(100, Math.round((reachableSet.size / endings.length) * 100)) : 0,
  };
}

/**
 * 推演 V2 结构化视图：地点关联网络、事件时间线、线索依赖链。
 * 兼容旧版副本（自动派生），若新副本已带显式字段则直接复用。
 */
export function deriveCaseStructureV2(record) {
  const rules = safeArr(record?.rules);
  const entities = safeArr(record?.entities);
  const choices = safeArr(record?.keyChoices);
  const endings = safeArr(record?.endings);
  const place = record?.place || '主现场';

  const locations = safeArr(record?.locations).length
    ? record.locations
    : [
        {
          id: 'loc-entry',
          name: `${place} · 入口区`,
          access: '初始抵达',
          links: ['核心观察区'],
          note: rules[0] ? `首次接触规则：${rules[0]}` : '建立现场第一印象与环境违和点',
        },
        {
          id: 'loc-core',
          name: `${place} · 核心观察区`,
          access: '完成基础勘察',
          links: ['实体活动区', '隐藏真相点'],
          note: record?.mechanism ? String(record.mechanism).slice(0, 68) : '验证底层运行规律的关键区域',
        },
        {
          id: 'loc-entity',
          name: entities[0]?.name ? `${entities[0].name}活动区` : `${place} · 危险内场`,
          access: rules[1] ? `需留意：${String(rules[1]).slice(0, 28)}` : '高风险通行',
          links: ['隐藏真相点'],
          note: entities[0]?.tell ? `可观测破绽：${entities[0].tell}` : '遭遇关键实体与收集核心证据',
        },
        {
          id: 'loc-exit',
          name: `${place} · 抉择与出口`,
          access: '凑齐线索或强行突破',
          links: [],
          note: endings[0]?.title ? `通向结局「${endings[0].title}」等 ${endings.length} 条终局` : '最终结算与撤离节点',
        },
      ];

  const timeline = safeArr(record?.timeline).length
    ? record.timeline
    : [
        { phase: '初始阶段', title: '踏入现场', event: `抵达${place}，明确目标「${record?.task || '查明异常'}」。` },
        { phase: '第一阶段', title: '异常初现', event: rules[0] || '第一处违和细节浮现，提示不能按常规行事。' },
        { phase: '第二阶段', title: '实体介入', event: entities[0] ? `${entities[0].name}出现：${entities[0].behavior || '开始施加压力'}` : '场内阻力升级，资源开始消耗。' },
        { phase: '第三阶段', title: '规则冲突', event: choices[0] ? (typeof choices[0] === 'string' ? choices[0] : choices[0].choice) : rules[rules.length - 1] || '多条线索交汇，必须做出取舍。' },
        { phase: '最终阶段', title: '终局结算', event: endings[0] ? `触发「${endings[0].title}」等结局并承担代价「${record?.cost || '未知'}」。` : '完成目标或触发失败代价。' },
      ];

  const clues = safeArr(record?.clues).length
    ? record.clues
    : [
        { step: '01', source: '环境与告示', find: rules[0] || '现场公开须知', leadsTo: '验证底层规律' },
        { step: '02', source: entities[0]?.name || '关键对象', find: entities[0]?.tell || '行为破绽与异常痕迹', leadsTo: '避开反噬并获取主动权' },
        { step: '03', source: '关键抉择', find: choices[0] ? (typeof choices[0] === 'string' ? choices[0] : choices[0].choice) : '高风险分叉选择', leadsTo: '揭开底层真相' },
        { step: '04', source: '真相闭环', find: String(record?.truth || '隐藏真相').slice(0, 70), leadsTo: endings[0]?.title ? `解锁「${endings[0].title}」` : '通向最优结局' },
      ];

  return { locations, timeline, clues };
}

/**
 * 从全部已有副本中抽取「世界观资产库」，支持跨副本继承。
 */
export function extractWorldVault(rows = []) {
  const places = new Map();
  const entities = new Map();
  const rules = new Map();
  const artifacts = new Map();

  for (const row of safeArr(rows)) {
    const rec = row?.record || row;
    if (!rec || typeof rec !== 'object' || !rec.title) continue;
    const genre = rec.genre || 'horror';
    const fromTitle = rec.title;

    if (rec.place && !places.has(rec.place)) {
      places.set(rec.place, {
        name: rec.place,
        dimension: rec.dimension || '现实层',
        genre,
        fromTitle,
        note: String(rec.intro || '').slice(0, 64),
      });
    }
    for (const e of safeArr(rec.entities)) {
      if (e?.name && !entities.has(e.name)) {
        entities.set(e.name, {
          name: e.name,
          genre,
          fromTitle,
          form: e.form || '',
          behavior: e.behavior || '',
          tell: e.tell || '',
        });
      }
    }
    const ruleKeyName = rec.fear || (rec.mechanism ? String(rec.mechanism).slice(0, 18) : '');
    if (ruleKeyName && !rules.has(`${genre}:${ruleKeyName}`)) {
      rules.set(`${genre}:${ruleKeyName}`, {
        name: ruleKeyName,
        genre,
        fromTitle,
        mechanism: String(rec.mechanism || '').slice(0, 72),
      });
    }
    if (rec.reward && !artifacts.has(rec.reward)) {
      artifacts.set(rec.reward, {
        name: rec.reward,
        genre,
        fromTitle,
        cost: rec.cost || '',
      });
    }
  }

  return {
    places: Array.from(places.values()),
    entities: Array.from(entities.values()),
    rules: Array.from(rules.values()),
    artifacts: Array.from(artifacts.values()),
  };
}
