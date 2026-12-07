/**
 * validate.mjs —— 把模型返回的 JSON 校验并归一化成前端能直接渲染的副本档案。
 *
 * 原则：宁可如实报错，也不把半截内容当成功塞给用户。
 * 校验失败时返回具体的字段名，前端就能说清"缺哪一段"。
 */

import { imageForPlace } from './catalog.mjs';

/* ─────────────────────────────────────────── 结局信号 ─────────────────── */

/**
 * 试玩引擎判定结局落点时认的几组关键词。
 *
 * 这里和 `src/play-engine.mjs` 的 `endingMatchScore` 是**同一张表的两份实现**：
 * 前端跑判定，服务端只做"这份副本能不能被玩"的提示，两边不能各写各的。
 * 两边一致性由 selftest 的「结局信号表与引擎一致」那条用例盯着，
 * 改关键词必须两边一起改，否则那条用例会红。
 */
export const ENDING_SIGNALS = [
  /照做|守规矩|按规则|规矩|按战术|遵循招式|遵循功法|遵循法则/,
  /看清|观察|线索|情报|悟机|阵眼/,
  /冒进|强闯|冒险|押上|闯过/,
  /稳妥|谨慎/,
  /道具|残片|随身|战利品|灵物|法器/,
];

/** 条件里有没有可判定信号（否定句也算有——它表达的是"没做到"，同样可判定） */
export function hasPlayableSignal(condition) {
  const text = String(condition || '');
  if (!text) return false;
  return ENDING_SIGNALS.some((pattern) => pattern.test(text));
}

/**
 * 恐怖套话黑名单。
 *
 * 真实抽样里这些词几乎每份副本都会出现几次，堆在一起就是"AI 写的恐怖小说"
 * 的典型味道。提示词里已经禁了，这里再做一次可观测的检查——
 * 光靠提示词约束是希望，能检测出来才是约束。
 */
export const CLICHE_PHRASES = [
  '头痛欲裂',
  '忽明忽暗',
  '静得可怕',
  '诡异的微笑',
  '没有五官',
  '坠入深渊',
  '刺破浓雾',
  '空气凝固',
  '脊背发凉',
];

/** 找出记录里用到的套话（返回去重后的词表） */
export function clichesIn(record) {
  const texts = [
    record?.intro,
    record?.mechanism,
    record?.truth,
    ...(record?.entities || []).map((e) => `${e?.form || ''}${e?.behavior || ''}${e?.tell || ''}`),
    ...(record?.endings || []).map((e) => `${e?.text || ''}`),
  ]
    .filter((t) => typeof t === 'string' && t)
    .join('\n');
  if (!texts) return [];
  return CLICHE_PHRASES.filter((phrase) => texts.includes(phrase));
}

/* ─────────────────────────────────────────── 解析 ───────────────────── */

/** 模型经常包 ```json 或前后带话，先剥再截取 */
export function extractJson(text) {
  if (typeof text !== 'string') return null;
  let s = text.trim();
  const fence = s.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fence) s = fence[1].trim();
  try {
    return JSON.parse(s);
  } catch {
    /* 继续尝试截取 */
  }
  const start = s.indexOf('{');
  const end = s.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(s.slice(start, end + 1));
  } catch {
    return null;
  }
}

/* ─────────────────────────────────────────── 小工具 ─────────────────── */

const str = (v) => (typeof v === 'string' ? v.trim() : '');

/** 模型爱在规则前面自己写序号，剥掉，避免前端再编号时出现「1. 1.」 */
export function stripLeadingIndex(text) {
  return String(text)
    .replace(/^\s*(?:[RrQq]\s*\d+|[（(]\s*\d+\s*[）)]|\d+)\s*[.、．:：)）]?\s*/, '')
    .trim();
}

/** Levenshtein，规则文本短，两行滚动数组够用 */
function editDistance(x, y) {
  const m = x.length;
  const n = y.length;
  if (m === 0) return n;
  if (n === 0) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  let curr = new Array(n + 1);
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = x[i - 1] === y[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }
  return prev[n];
}

/* ─────────────────────────────────────────── 扣题自检 ───────────────── */

/**
 * 中文虚词与高频占位词：做关键词匹配时要剔掉，否则"的/了/在"会到处命中。
 */
const STOPWORDS = new Set(
  '的 了 在 是 和 与 或 也 都 就 而 及 等 被 把 让 使 对 从 到 向 为 以 于 由 并 但 却 又 再 还 很 更 最 太 不 没 无 有 这 那 它 他 她 你 我 们 个 些 种 条 次 时 时候 之 其 中 上 下 内 外 前 后 里 边 会 能 可 要 需 应 该 得 着 过 呢 吗 吧 啊 嘛 一个 一种 一样 什么 怎么 如何 因为 所以 但是 如果 虽然 然后 而且 已经 自己 这里 那里 这个 那个 然后 之后 之前 时候'.split(
    /\s+/
  )
);

/** 把一段中文切成二元组——不用分词库，滑动窗口足够做扣题判断 */
function grams(text) {
  const clean = String(text || '')
    .replace(/[，。！？、；：""''「」『』（）()【】《》\s·—…\-]/g, ' ')
    .replace(/[A-Za-z0-9]+/g, ' ');
  const out = new Set();
  for (const chunk of clean.split(/\s+/)) {
    if (!chunk) continue;
    if (chunk.length <= 2) {
      if (!STOPWORDS.has(chunk)) out.add(chunk);
      continue;
    }
    // 必须用滑动窗口（步长 1）：按 2 切会让「钟楼」和「楼钟」这种错位永远对不上
    for (let i = 0; i + 2 <= chunk.length; i += 1) {
      const g = chunk.slice(i, i + 2);
      if (!STOPWORDS.has(g)) out.add(g);
    }
  }
  return out;
}

export function overlapScore(a, b) {
  const A = grams(a);
  const B = grams(b);
  if (!A.size || !B.size) return 0;
  let hit = 0;
  for (const g of A) if (B.has(g)) hit += 1;
  return hit / Math.min(A.size, B.size);
}

/**
 * 内容自检：只检查**结构关系**，不评判文笔。
 *
 * 三类问题会让人玩到一半发现"这副本是散的"：
 *   1. 简介和机制各说各的（同一个地方，两种规则）
 *   2. 结局条件跟任何一条规则都对不上（玩家无从推理）
 *
 * 只做「结局 vs 规则」是因为实测区分度够（相关 0.41 / 无关 0.00）。
 * 试过「实体 vs 机制」「简介 vs 机制」，相关样本只有 0.07 上下、无关样本也能到 0.07，
 * 阈值怎么调都会误报，所以不做。
 *
 * 这类问题不适合直接判失败——文本匹配天然有误差，误杀比放过更伤。
 * 所以返回警告，随生成结果一起给前端显示，让人自己判断。
 */
export function contentWarnings(record) {
  const warnings = [];
  const rules = Array.isArray(record?.rules) ? record.rules : [];
  const endings = Array.isArray(record?.endings) ? record.endings : [];

  // 套话检查：提示词里已经禁了这些词，所以**一个都要报**。
  // 之前定的是"命中 2 个以上才报"，结果真实生成里只出现一个"忽明忽暗"时被漏掉，
  // 阈值是凑出来的噪音控制，不是判定标准。
  const cliches = record?.genre && record.genre !== 'horror' ? [] : clichesIn(record);
  if (cliches.length >= 1) {
    warnings.push({
      field: 'text',
      kind: 'cliche',
      message: `正文用了常见的恐怖套话：${cliches.join('、')}`,
    });
  }
  // 结局条件能不能被玩出来：一条都没有可判定信号时提示——这种副本打起来
  // 全是靠线索分档，玩家做什么都不会改变落到哪个结局
  const playable = endings.filter((ending) => hasPlayableSignal(ending?.condition));
  if (endings.length > 0 && playable.length === 0) {
    warnings.push({
      field: 'endings',
      kind: 'unplayable',
      message: '所有结局的达成条件都没有可判定的做法（照做规矩／看清线索／冒进／稳妥／道具），试玩时这条不会影响落点',
    });
  }
  // 2. 结局条件是否踩到规则：每个结局至少该和一条规则有交集
  //    「按规则…」「遵守全部…」这类总结式条件天然不点名具体规则，
  //    真模型实测里最佳结局就是这么写的，不该算脱节。
  const SUMMARY_CONDITION = /(按规则|依照规则|遵守|照做|全部规则|所有规则|每一步都|全程|按战术|遵循招式|遵循功法|遵循法则)/;
  const detached = endings.filter((ending) => {
    if (!ending?.condition) return false;
    if (SUMMARY_CONDITION.test(ending.condition)) return false;
    return !rules.some((rule) => overlapScore(ending.condition, rule) >= 0.12);
  });
  if (rules.length && detached.length === endings.length && endings.length > 0) {
    warnings.push({
      field: 'endings',
      kind: 'detached',
      message: `全部 ${endings.length} 个结局的条件都与规则无关，玩家没有推理依据`,
    });
  } else if (detached.length) {
    warnings.push({
      field: 'endings',
      kind: 'detached',
      message: `${detached.length} 个结局的条件与规则无关：${detached.map((e) => e.title).join('、')}`,
    });
  }


  return warnings;
}

/**
 * 找出「把一条规则取反当第二条」的镜像对。
 *
 * 这类规则是无解而不是矛盾：玩家一眼看出不可能同时遵守，副本立刻失去意义。
 * 判据分三层，阈值都是从真实产物里量出来的（见 test/selftest.mjs 的用例）：
 *   - 主干相似度 ≥ 0.85：直接判定，不看极性（抓「请立刻上车／请立刻下车」这种反义动作）
 *   - 极性相反（一条含禁止类词、一条不含）时，再放宽到 0.72、子串包含、前缀相似
 */
export function findMirroredRules(rules) {
  const modal = /(必须|禁止|不得|不可|可以|允许|需要|应当|务必|严禁|不准|不要)/g;
  const filler = /(任何|所有|一切|都|均|也|还|并且|同时|的时候|情况|状态)/g;
  const negatives = /(禁止|不得|不可|不准|严禁|不要)/;

  const norm = (s) =>
    String(s)
      .replace(modal, '')
      .replace(filler, '')
      .replace(/[，。、；：！？"'「」『』（）()【】\s]/g, '')
      .trim();

  const items = rules.map((text, i) => ({ text, i, stem: norm(text), neg: negatives.test(text) }));
  const pairs = [];

  for (let a = 0; a < items.length; a++) {
    for (let b = a + 1; b < items.length; b++) {
      const A = items[a];
      const B = items[b];
      if (!A.stem || !B.stem) continue;

      const dist = editDistance(A.stem, B.stem);
      const base = Math.max(A.stem.length, B.stem.length);
      const similarity = base === 0 ? 1 : 1 - dist / base;

      if (similarity >= 0.85) {
        pairs.push({ a: A.i, b: B.i, similarity: Number(similarity.toFixed(2)), how: 'verbatim' });
        continue;
      }
      if (A.neg === B.neg) continue;

      const longer = A.stem.length >= B.stem.length ? A.stem : B.stem;
      const shorter = A.stem.length >= B.stem.length ? B.stem : A.stem;
      const contained = shorter.length >= 3 && longer.includes(shorter);

      let k = 0;
      while (k < A.stem.length && k < B.stem.length && A.stem[k] === B.stem[k]) k++;
      const prefixRatio = k / Math.min(A.stem.length, B.stem.length);

      if (similarity >= 0.72 || contained || prefixRatio >= 0.6) {
        pairs.push({
          a: A.i,
          b: B.i,
          similarity: Number(similarity.toFixed(2)),
          how: contained ? 'contained' : prefixRatio >= 0.6 ? 'prefix' : 'similar',
        });
      }
    }
  }
  return pairs;
}

/* ─────────────────────────────────────────── 归一化 ─────────────────── */

const FIELD_LABELS = {
  title: '标题',
  intro: '简介',
  place: '地点',
  task: '任务目标',
  mechanism: '运行机制',
  rules: '入场规则',
  truth: '隐藏真相',
  entities: '诡异实体',
  keyChoices: '关键选择',
  reward: '收益',
  cost: '代价',
  endings: '结局',
};

function labelOf(field) {
  return FIELD_LABELS[field] || field;
}

/** 生成一个稳定可读的档案编号：由参数哈希决定，同参数同编号 */
export function makeCaseId(input) {
  const seed = [
    input.place?.name,
    input.dimension?.id,
    input.difficulty?.id,
    input.fear,
    input.task,
    input.prompt,
    input.title,
  ].join('|');
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return `CASE-${String(100 + (h % 900)).padStart(3, '0')}`;
}

/**
 * 兜底修正：把"内容大体合格、只是数量越界或有重复"的结果救回来。
 *
 * 只做**不发明内容**的修正：
 *   - 超过上限的截断（规则/实体/抉择/结局）
 *   - 重复/镜像规则去掉后出现的那一条
 * 缺内容（规则少、实体少、字数不够）一律不修 —— 那不是修正，是造假。
 *
 * @returns {{raw:object, notes:string[]} | null} 没救活时返回 null
 */
export function salvageRecord(raw, input) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;

  const shape = input?.difficulty?.structure || {};
  const rulesMin = shape.rulesMin ?? 3;
  const rulesMax = shape.rulesMax ?? 8;
  const entitiesMax = Math.min(shape.entitiesMax ?? 6, 6);
  const choicesMax = shape.choicesMax ?? 6;
  const endingsMax = input?.difficulty?.endingCount?.[1] ?? 4;

  const next = { ...raw };
  const notes = [];

  if (Array.isArray(raw.rules)) {
    let rules = raw.rules.slice();
    if (rules.length > rulesMax) {
      rules = rules.slice(0, rulesMax);
      notes.push(`规则超量，截到 ${rulesMax} 条`);
    }
    // 检测前先剥掉「一、」「1.」这类前缀：否则前缀差异会把相似度压到阈值以下，
    // 明明镜像的两条规则反而漏判（selftest 里就是这么抓到的）
    const mirrored = findMirroredRules(rules.map((rule) => stripLeadingIndex(String(rule))));
    if (mirrored.length) {
      // 保留先出现的那条，丢掉后面的重复项
      const drop = new Set(mirrored.map((pair) => pair.b));
      if (rules.length - drop.size >= rulesMin) {
        rules = rules.filter((_, index) => !drop.has(index));
        notes.push(`去掉 ${drop.size} 条重复规则`);
      }
    }
    next.rules = rules;
  }

  if (Array.isArray(raw.entities) && raw.entities.length > entitiesMax) {
    next.entities = raw.entities.slice(0, entitiesMax);
    notes.push(`实体超量，截到 ${entitiesMax} 个`);
  }
  if (Array.isArray(raw.keyChoices) && raw.keyChoices.length > choicesMax) {
    next.keyChoices = raw.keyChoices.slice(0, choicesMax);
    notes.push(`关键选择超量，截到 ${choicesMax} 条`);
  }
  if (Array.isArray(raw.endings) && raw.endings.length > endingsMax) {
    next.endings = raw.endings.slice(0, endingsMax);
    notes.push(`结局超量，截到 ${endingsMax} 个`);
  }

  return notes.length ? { raw: next, notes } : null;
}

/**
 * 校验并归一化。
 * @returns {{ok:true, record:object}} 或 {{ok:false, field:string, reason:string, detail?:any}}
 */
export function validateRecord(raw, input) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, field: 'root', reason: 'not-object' };
  }

  const title = str(raw.title).replace(/^[《「『]|[》」』]$/g, '').trim();
  if (title.length < 4) return { ok: false, field: 'title', reason: 'too-short' };

  const intro = str(raw.intro);
  if (intro.length < 60) return { ok: false, field: 'intro', reason: 'too-short' };

  const task = str(raw.task);
  if (!task) return { ok: false, field: 'task', reason: 'missing' };

  const mechanism = str(raw.mechanism);
  if (mechanism.length < 40) return { ok: false, field: 'mechanism', reason: 'too-short' };

  const truth = str(raw.truth);
  if (truth.length < 30) return { ok: false, field: 'truth', reason: 'too-short' };

  const reward = str(raw.reward);
  if (!reward) return { ok: false, field: 'reward', reason: 'missing' };

  const cost = str(raw.cost);
  if (!cost) return { ok: false, field: 'cost', reason: 'missing' };

  /**
   * 档案体量按难度走。
   *
   * 新手要求"规则少、怪物少、分支少"，噩梦反过来——否则选难度只是换标签，
   * 产出形状完全一样。没配 structure 的难度回落到旧的全局区间，老记录照样能校验。
   */
  const shape = input.difficulty?.structure || {};
  const rulesMin = shape.rulesMin ?? 3;
  const rulesMax = shape.rulesMax ?? 8;
  const entitiesMin = shape.entitiesMin ?? 1;
  const entitiesMax = Math.min(shape.entitiesMax ?? 6, 6);
  const choicesMin = shape.choicesMin ?? 2;
  const choicesMax = shape.choicesMax ?? 6;

  const rules = Array.isArray(raw.rules)
    ? raw.rules.map((r) => stripLeadingIndex(str(r))).filter(Boolean)
    : [];
  if (rules.length < rulesMin) return { ok: false, field: 'rules', reason: 'too-few', detail: { got: rules.length, need: rulesMin } };
  if (rules.length > rulesMax) return { ok: false, field: 'rules', reason: 'too-many', detail: { got: rules.length, max: rulesMax } };

  const mirrored = findMirroredRules(rules);
  if (mirrored.length > 0) {
    return { ok: false, field: 'rules', reason: 'mirrored', detail: mirrored };
  }

  /**
   * 实体（怪物）必须留下来。
   *
   * 这里曾经漏掉过：提示词让模型写 entities，校验器却没读，
   * 结果生成的副本一个怪物都没有，配图也画不出怪物样式。
   * 提示词要了三样东西（name/form/behavior），缺 name 或 form 的条目丢掉。
   */
  const entities = Array.isArray(raw.entities)
    ? raw.entities
        .map((e) => ({
          name: str(e?.name),
          form: str(e?.form),
          behavior: str(e?.behavior),
          tell: str(e?.tell),
        }))
        .filter((e) => e.name && e.form)
        .slice(0, 6)
    : [];
  if (entities.length < entitiesMin) return { ok: false, field: 'entities', reason: 'too-few', detail: { got: entities.length, need: entitiesMin } };
  if (entities.length > entitiesMax) return { ok: false, field: 'entities', reason: 'too-many', detail: { got: entities.length, max: entitiesMax } };

  const keyChoices = Array.isArray(raw.keyChoices)
    ? raw.keyChoices
        .map((c) => ({
          choice: stripLeadingIndex(str(c?.choice)),
          consequence: str(c?.consequence),
        }))
        .filter((c) => c.choice && c.consequence)
    : [];
  if (keyChoices.length < choicesMin) return { ok: false, field: 'keyChoices', reason: 'too-few', detail: { got: keyChoices.length, need: choicesMin } };
  if (keyChoices.length > choicesMax) return { ok: false, field: 'keyChoices', reason: 'too-many', detail: { got: keyChoices.length, max: choicesMax } };

  const endings = Array.isArray(raw.endings)
    ? raw.endings
        .map((e) => ({
          title: str(e?.title),
          condition: str(e?.condition),
          text: str(e?.text),
        }))
        .filter((e) => e.title && e.condition)
    : [];
  const minEndings = input.difficulty?.endingCount?.[0] ?? 2;
  if (endings.length < minEndings) {
    return { ok: false, field: 'endings', reason: 'too-few', detail: { got: endings.length, need: minEndings } };
  }

  const place = str(raw.place) || input.place.name;

  /**
   * 封面按「用户选的地点」取，不按模型返回的地点文字取。
   *
   * 实测踩到：用户选「荒弃校园」，模型把 place 写成「第十三中学」——
   * 更具体、也更好，但它匹配不到预设地点，封面就回落成了不相干的图。
   * 用户选的是哪一类场景，就该出哪一张图。
   */
  const image = imageForPlace(input.place.name, input.genre?.id || 'horror');

  // V2 显式结构字段（可选，若模型/编辑器提供则规范化保留，缺失时由前端 deriveCaseStructureV2 自动派生）
  const locations = normalizeLocations(raw.locations);
  const timeline = normalizeTimeline(raw.timeline);
  const clues = normalizeClues(raw.clues);

  return {
    ok: true,
    record: {
      id: makeCaseId(input),
      genre: input.genre?.id || 'horror',
      title,
      intro,
      place,
      dimension: input.dimension.name,
      difficultyId: input.difficulty.id,
      task,
      fear: input.fear,
      difficulty: input.difficulty.name,
      type: input.type,
      size: input.size,
      style: input.style,
      image,
      label: `${input.size} · ${input.difficulty.label} · ${input.style}`,
      mechanism,
      rules,
      truth,
      keyChoices,
      endings,
      entities,
      reward,
      cost,
      ...(locations.length ? { locations } : {}),
      ...(timeline.length ? { timeline } : {}),
      ...(clues.length ? { clues } : {}),
      // 标记来源，前端据此区分「模型生成」与「预设样例」
      source: 'model',
      generatedAt: new Date().toISOString(),
    },
  };
}

export function normalizeLocations(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((x) => x && typeof x === 'object' && String(x.name || '').trim())
    .slice(0, 8)
    .map((x, idx) => ({
      id: String(x.id || `loc-${idx + 1}`).trim().slice(0, 32),
      name: String(x.name).trim().slice(0, 40),
      access: String(x.access || '自由通行').trim().slice(0, 60),
      links: Array.isArray(x.links)
        ? x.links.map((l) => String(l || '').trim().slice(0, 40)).filter(Boolean).slice(0, 6)
        : [],
      note: String(x.note || '').trim().slice(0, 120),
    }));
}

export function normalizeTimeline(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((x) => x && typeof x === 'object' && (String(x.title || '').trim() || String(x.event || '').trim()))
    .slice(0, 8)
    .map((x, idx) => ({
      phase: String(x.phase || `第${idx + 1}阶段`).trim().slice(0, 24),
      title: String(x.title || `节点 ${idx + 1}`).trim().slice(0, 36),
      event: String(x.event || '').trim().slice(0, 160),
    }));
}

export function normalizeClues(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((x) => x && typeof x === 'object' && (String(x.find || '').trim() || String(x.source || '').trim()))
    .slice(0, 8)
    .map((x, idx) => ({
      step: String(x.step || String(idx + 1).padStart(2, '0')).trim().slice(0, 12),
      source: String(x.source || '现场观察').trim().slice(0, 40),
      find: String(x.find || '').trim().slice(0, 140),
      leadsTo: String(x.leadsTo || '').trim().slice(0, 120),
    }));
}

/** 给前端/日志看的简短失败描述 */
export function describeFailure(failure) {
  const name = labelOf(failure.field);
  const map = {
    'not-object': '返回的不是 JSON 对象',
    'too-short': `${name}太短`,
    missing: `缺少${name}`,
    'too-few': `${name}条数不足`,
    'too-many': `${name}条数过多`,
    mirrored: `${name}里有互相取反的条目`,
  };
  return map[failure.reason] || `${name}不合格`;
}






