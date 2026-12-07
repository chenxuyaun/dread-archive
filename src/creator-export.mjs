/**
 * creator-export.mjs —— 歧路档案创作输出转化器（零依赖纯函数，前后端/单测共用）。
 *
 * 将一份副本档案无损转化为三种专业创作产物：
 *   1. novel-outline  ：可直接动笔的 5 章网文章节细纲（.md）
 *   2. trpg-handout   ：严格隔离 [HANDOUT] 与 [GM-ONLY] 的跑团主持人手卡（.md）
 *   3. yuncai-pack    ：结构化云章创作包 yuncai-story-pack/v1（.json）
 */

const GENRE_META = {
  horror: {
    name: '恐怖怪谈',
    ruleLabel: '异常规矩',
    entityLabel: '诡异实体',
    truthLabel: '隐藏真相',
    tone: '悬疑压迫、规则推演、克制留白',
  },
  urban_martial: {
    name: '都市高武',
    ruleLabel: '武道法则',
    entityLabel: '关键人物与强敌',
    truthLabel: '事件真相',
    tone: '现代都市、气血交锋、硬派节奏',
  },
  cultivation: {
    name: '修仙玄幻',
    ruleLabel: '宗门戒律 / 灵脉法则',
    entityLabel: '关键人物与灵物',
    truthLabel: '因果真相',
    tone: '古典仙侠、因果推演、境界试炼',
  },
};

function genreMeta(genre) {
  return GENRE_META[genre] || GENRE_META.horror;
}

function safeList(value) {
  return Array.isArray(value) ? value.filter(Boolean) : [];
}

function buildChapters(record) {
  const meta = genreMeta(record.genre);
  const rules = safeList(record.rules);
  const entities = safeList(record.entities);
  const choices = safeList(record.keyChoices);
  const endings = safeList(record.endings);
  const firstEntity = entities[0];
  const secondEntity = entities[1] || entities[0];

  return [
    {
      chapter: 1,
      title: `初入${record.place || '未知之地'}`,
      goal: `确立主角入局动机：${record.task || '调查异常并寻找出路'}`,
      conflict: record.intro || '主角踏入看似平常却暗藏违和感的现场。',
      ruleTriggers: rules.slice(0, 1),
      cast: firstEntity ? [firstEntity.name] : [],
      hook: rules[0]
        ? `主角首次撞见第一条${meta.ruleLabel}：「${rules[0]}」，意识到此地不能按常理行事。`
        : `现场细节出现第一处不可逆的违和，退路悄然收紧。`,
    },
    {
      chapter: 2,
      title: `${meta.ruleLabel}的边界`,
      goal: `通过小代价试探，摸清「${record.fear || '核心机制'}」的真实触发条件`,
      conflict: record.mechanism || '表面秩序背后存在可被观测和利用的底层规律。',
      ruleTriggers: rules.slice(1, 3),
      cast: entities.map((e) => e.name).filter(Boolean),
      hook: firstEntity
        ? `${firstEntity.name}现身试探（${firstEntity.behavior || '按固定规律行动'}），逼迫主角立刻验证线索。`
        : '试探触动了隐藏机制，时间或资源开始吃紧。',
    },
    {
      chapter: 3,
      title: secondEntity ? `直面${secondEntity.name}` : '局势失控与正面交锋',
      goal: `利用破绽周旋并夺取关键主动权`,
      conflict: secondEntity
        ? `${secondEntity.name}（${secondEntity.form || '形态不明'}）阻断主线，其破绽在于：${secondEntity.tell || '需从前文规则反推'}。`
        : '随着线索拼齐，场景中的敌对压力骤然升级。',
      ruleTriggers: rules.slice(2),
      cast: secondEntity ? [secondEntity.name] : [],
      hook: choices[0]
        ? `局势逼近第一个分水岭：${choices[0]}`
        : '主角掌握了足以逆转局面的关键物证，却发现背后牵涉更深。',
    },
    {
      chapter: 4,
      title: `抉择与${meta.truthLabel}`,
      goal: `揭开「${record.title || '本案'}」的底层因果，做出决定结局的取舍`,
      conflict: record.truth || '所有看似割裂的规则最终指向同一个核心真相。',
      ruleTriggers: choices,
      cast: entities.map((e) => e.name).filter(Boolean),
      hook: choices[1]
        ? `最后关头的代价摆在眼前：${choices[1]}`
        : '真相大白的一刻，主角必须在保住收获与规避代价之间落子。',
    },
    {
      chapter: 5,
      title: endings[0]?.title ? `收束：${endings[0].title}` : '结局与余波',
      goal: `兑现前文伏笔，结算收获与带回主世界的余波`,
      conflict: endings.length
        ? endings.map((e, i) => `分支 ${i + 1}「${e.title}」（${e.condition || '按前文抉择判定'}）：${e.text || ''}`).join('；')
        : '按主角在关键抉择中的取舍落下最终结局。',
      ruleTriggers: [],
      cast: [],
      hook: `带走遗产「${record.reward || '关键收获'}」，同时背负余波「${record.cost || '未尽代价'}」，为下一卷/续作埋下引子。`,
    },
  ];
}

export function buildNovelOutlineMarkdown(record) {
  const meta = genreMeta(record.genre);
  const chapters = buildChapters(record);
  const entities = safeList(record.entities);
  const rules = safeList(record.rules);

  const lines = [
    `# 《${record.title || '未命名副本'}》网文章节细纲`,
    '',
    `> 档案编号：${record.id || 'DRAFT'} ｜ 题材：${meta.name} ｜ 维度：${record.dimension || '现实层'} ｜ 风格：${record.style || '默认'} ｜ 叙事基调：${meta.tone}`,
    '',
    '## 一、核心卖点与世界观锚点',
    `- **场景舞台**：${record.place || '未指定'}（${record.size || '中型副本'}）`,
    `- **主角目标**：${record.task || '未指定'}`,
    `- **核心驱动**：${record.fear || '未指定'}`,
    `- **故事梗概**：${record.intro || ''}`,
    `- **底层机制**：${record.mechanism || ''}`,
    `- **${meta.truthLabel}**：${record.truth || ''}`,
    '',
    `## 二、核心${meta.ruleLabel}（伏笔清单）`,
    ...rules.map((r, i) => `${i + 1}. ${r}`),
    '',
    `## 三、出场${meta.entityLabel}`,
    ...(entities.length
      ? entities.map(
          (e, i) =>
            `### ${i + 1}. ${e.name}\n- **外形/特征**：${e.form || '待补全'}\n- **行为模式**：${e.behavior || '待补全'}\n- **破绽/弱点**：${e.tell || '待补全'}`
        )
      : ['- （当前未配置具名实体）']),
    '',
    '## 四、五章标准细纲',
    ...chapters.flatMap((ch) => [
      `### 第 ${ch.chapter} 章：${ch.title}`,
      `- **本章目标**：${ch.goal}`,
      `- **核心冲突**：${ch.conflict}`,
      ...(ch.cast.length ? [`- **出场角色**：${ch.cast.join('、')}`] : []),
      ...(ch.ruleTriggers.length ? [`- **涉及规则/抉择**：${ch.ruleTriggers.join(' ｜ ')}`] : []),
      `- **章末钩子**：${ch.hook}`,
      '',
    ]),
    '## 五、卷末结算与续作接口',
    `- **带出收益（副本遗产）**：${record.reward || '无'}`,
    `- **遗留代价（后续隐患）**：${record.cost || '无'}`,
  ];

  return lines.join('\n');
}

export function buildTrpgHandoutMarkdown(record) {
  const meta = genreMeta(record.genre);
  const rules = safeList(record.rules);
  const entities = safeList(record.entities);
  const choices = safeList(record.keyChoices);
  const endings = safeList(record.endings);

  const lines = [
    `# 【TRPG 开团手卡】${record.title || '未命名模组'}`,
    '',
    `- **档案编号**：${record.id || 'DRAFT'}`,
    `- **题材 / 维度**：${meta.name} · ${record.dimension || '现实层'}`,
    `- **推荐规模 / 强度**：${record.size || '中型副本'} · ${record.difficulty || '微恐'}`,
    '',
    '---',
    '',
    '## [HANDOUT] 玩家公开信息（可直接朗读或分发）',
    '',
    `> **开场朗读词（${record.place || '现场'}）**`,
    `> ${record.intro || ''}`,
    '',
    `**本次委托 / 行动目标**：${record.task || '查明异状并安全离开'}`,
    '',
    `### 公开${meta.ruleLabel}`,
    ...rules.map((r, i) => `${i + 1}. ${r}`),
    '',
    '---',
    '',
    '## [GM-ONLY] 主持人机密（请勿向玩家展示）',
    '',
    `- **核心驱动**：${record.fear || ''}`,
    `- **底层运行机制**：${record.mechanism || ''}`,
    `- **${meta.truthLabel}**：${record.truth || ''}`,
    '',
    `### ${meta.entityLabel}速查表`,
    '| 名称 | 形态特征 | 行为规律 | 可利用破绽 |',
    '| --- | --- | --- | --- |',
    ...(entities.length
      ? entities.map(
          (e) =>
            `| ${String(e.name || '').replace(/\|/g, '/')} | ${String(e.form || '').replace(/\|/g, '/')} | ${String(e.behavior || '').replace(/\|/g, '/')} | ${String(e.tell || '').replace(/\|/g, '/')} |`
        )
      : ['| （无） | - | - | - |']),
    '',
    '### 关键抉择节点',
    ...(choices.length ? choices.map((c, i) => `${i + 1}. ${c}`) : ['- 按现场调查进度自由裁定']),
    '',
    '### 结局判定表',
    ...(endings.length
      ? endings.map(
          (e, i) =>
            `${i + 1}. **${e.title || `结局 ${i + 1}`}**\n   - 触发条件：${e.condition || '由主持人综合判定'}\n   - 结算描写：${e.text || ''}`
        )
      : ['- 由主持人根据目标完成度裁定']),
    '',
    '### 团后奖惩',
    `- **成功收益**：${record.reward || '无'}`,
    `- **伴随代价**：${record.cost || '无'}`,
  ];

  return lines.join('\n');
}

export function buildYuncaiStoryPack(record, artMap = {}) {
  const meta = genreMeta(record.genre);
  const entities = safeList(record.entities);
  const chapters = buildChapters(record);
  const sceneUrl = artMap.scene || record.sceneUrl || record.image || '';

  const storyboardPrompts = [
    {
      shot: 'scene',
      title: `${record.place || '主场景'} · 建立镜头`,
      prompt: `${meta.name}，${record.style || ''}，${record.dimension || ''}，${record.place || ''}：${String(record.intro || '').slice(0, 120)}`,
      imageUrl: sceneUrl,
    },
    ...entities.map((e, index) => ({
      shot: `entity-${index}`,
      title: `${e.name || `角色 ${index + 1}`} · 人物/实体定妆`,
      prompt: `${e.name || ''}，${e.form || ''}，行为特征：${e.behavior || ''}`,
      imageUrl: artMap[`entity-${index}`] || '',
    })),
  ];

  return {
    format: 'yuncai-story-pack/v1',
    exportedAt: new Date().toISOString(),
    source: 'dread-archive',
    project: {
      id: record.id || 'DRAFT',
      title: record.title || '未命名副本',
      genre: record.genre || 'horror',
      genreName: meta.name,
      dimension: record.dimension || '现实层',
      style: record.style || '',
      difficulty: record.difficulty || '',
      size: record.size || '',
      place: record.place || '',
      logline: record.intro || '',
      task: record.task || '',
      driver: record.fear || '',
      mechanism: record.mechanism || '',
      truth: record.truth || '',
      reward: record.reward || '',
      cost: record.cost || '',
      coverUrl: sceneUrl,
    },
    worldRules: safeList(record.rules),
    keyChoices: safeList(record.keyChoices),
    characters: entities.map((e, index) => ({
      id: `entity-${index}`,
      name: e.name || `实体 ${index + 1}`,
      role: meta.entityLabel,
      appearance: e.form || '',
      behavior: e.behavior || '',
      weakness: e.tell || '',
      imageUrl: artMap[`entity-${index}`] || '',
    })),
    chapters,
    endings: safeList(record.endings).map((e) => ({
      title: e.title || '',
      condition: e.condition || '',
      summary: e.text || '',
    })),
    storyboardPrompts,
  };
}

export function buildCreatorExport(kind, record, artMap = {}) {
  const baseName = String(record?.title || '副本').replace(/[\\/:*?"<>|]/g, '_');
  if (kind === 'trpg-handout') {
    return {
      kind,
      label: 'TRPG 主持人手卡',
      filename: `${baseName}-TRPG手卡.md`,
      mime: 'text/markdown;charset=utf-8',
      content: buildTrpgHandoutMarkdown(record),
    };
  }
  if (kind === 'yuncai-pack') {
    return {
      kind,
      label: '云章创作包 JSON',
      filename: `${baseName}-yuncai-pack.json`,
      mime: 'application/json;charset=utf-8',
      content: JSON.stringify(buildYuncaiStoryPack(record, artMap), null, 2),
    };
  }
  return {
    kind: 'novel-outline',
    label: '网文章节细纲',
    filename: `${baseName}-章节细纲.md`,
    mime: 'text/markdown;charset=utf-8',
    content: buildNovelOutlineMarkdown(record),
  };
}

/**
 * 整条续作系列的多部曲合并输出（连续卷纲 / 战役手卡 / 合并云章创作包）。
 */
export function buildSeriesCreatorExport(kind, seriesRecords = [], artMap = {}) {
  const list = Array.isArray(seriesRecords) ? seriesRecords.filter(Boolean) : [];
  if (list.length <= 1) return buildCreatorExport(kind, list[0] || {}, artMap);

  const root = list[0];
  const baseName = String(root.title || '系列副本').replace(/[\\/:*?"<>|]/g, '_');

  if (kind === 'yuncai-pack') {
    const mergedChapters = [];
    const seenChar = new Set();
    const mergedChars = [];
    const mergedRules = [];
    const mergedShots = [];
    let chapterOffset = 0;

    list.forEach((rec, partIdx) => {
      const pack = buildYuncaiStoryPack(rec, partIdx === 0 ? artMap : {});
      for (const r of pack.worldRules) {
        mergedRules.push(`【第 ${partIdx + 1} 部·${rec.title}】${r}`);
      }
      for (const ch of pack.characters) {
        if (!seenChar.has(ch.name)) {
          seenChar.add(ch.name);
          mergedChars.push(ch);
        }
      }
      for (const chap of pack.chapters) {
        chapterOffset += 1;
        mergedChapters.push({
          ...chap,
          chapter: chapterOffset,
          title: `第${partIdx + 1}卷 · ${chap.title}`,
        });
      }
      for (const shot of pack.storyboardPrompts) {
        mergedShots.push({
          ...shot,
          shot: `part${partIdx + 1}-${shot.shot}`,
          title: `第 ${partIdx + 1} 部 · ${shot.title}`,
        });
      }
    });

    const firstPack = buildYuncaiStoryPack(root, artMap);
    const combined = {
      ...firstPack,
      project: {
        ...firstPack.project,
        title: `${root.title}（共 ${list.length} 部系列）`,
      },
      worldRules: mergedRules,
      characters: mergedChars,
      chapters: mergedChapters,
      storyboardPrompts: mergedShots,
    };
    return {
      kind,
      label: `云章系列创作包（共 ${list.length} 部）`,
      filename: `${baseName}-系列${list.length}部-yuncai-pack.json`,
      mime: 'application/json;charset=utf-8',
      content: JSON.stringify(combined, null, 2),
    };
  }

  if (kind === 'trpg-handout') {
    const sections = list.map(
      (rec, i) => `<!-- 第 ${i + 1} 幕 / 共 ${list.length} 幕 -->\n\n${buildTrpgHandoutMarkdown(rec)}`
    );
    return {
      kind,
      label: `TRPG 系列战役手卡（共 ${list.length} 幕）`,
      filename: `${baseName}-系列${list.length}幕-TRPG手卡.md`,
      mime: 'text/markdown;charset=utf-8',
      content: `# 【TRPG 系列战役】${root.title}（共 ${list.length} 幕）\n\n${sections.join('\n\n---\n\n')}`,
    };
  }

  const volumes = list.map(
    (rec, i) => `## 第 ${i + 1} 卷：${rec.title || `第 ${i + 1} 部`}\n\n${buildNovelOutlineMarkdown(rec)}`
  );
  return {
    kind: 'novel-outline',
    label: `网文系列总纲（共 ${list.length} 卷）`,
    filename: `${baseName}-系列${list.length}卷-细纲.md`,
    mime: 'text/markdown;charset=utf-8',
    content: `# 《${root.title}》系列多卷细纲（共 ${list.length} 卷）\n\n${volumes.join('\n\n---\n\n')}`,
  };
}
