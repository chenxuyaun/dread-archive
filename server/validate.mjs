/**
 * validate.mjs —— 把模型返回的 JSON 校验并归一化成前端能直接渲染的副本档案。
 *
 * 原则：宁可如实报错，也不把半截内容当成功塞给用户。
 * 校验失败时返回具体的字段名，前端就能说清"缺哪一段"。
 */

import { imageForPlace } from './catalog.mjs';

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
  const image = imageForPlace(input.place.name);

  return {
    ok: true,
    record: {
      id: makeCaseId(input),
      title,
      intro,
      place,
      dimension: input.dimension.name,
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
      // 标记来源，前端据此区分「模型生成」与「预设样例」
      source: 'model',
      generatedAt: new Date().toISOString(),
    },
  };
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

