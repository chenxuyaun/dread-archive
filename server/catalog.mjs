/**
 * catalog.mjs —— 维度、难度、恐怖来源等全部业务枚举的唯一来源。
 *
 * 为什么集中在这里：
 *   1. 维度必须真的影响生成结果（地点表现、空间/时间规律、线索形式、逃离方式），
 *      所以每个维度都带四组可被写进提示词的字段，而不是只有一个名字。
 *   2. 难度和维度是两个独立参数。难度只控制压力强度与后果可逆性，
 *      不能因为选了"新手"就被映射成低维度或反过来。
 *   3. 前端要显示说明文字，服务端要拼提示词，两边读同一份数据，避免漂移。
 */

/* ─────────────────────────────────────────── 维度 ───────────────────── */

/**
 * 每个维度四组字段，缺一不可：
 *   world  —— 这是什么样的世界层级（给读者的一句话定位）
 *   sense  —— 地点在这个层级里看起来/听起来有什么不同（影响场景描写）
 *   law    —— 空间与时间遵循什么规律（影响机制与规则）
 *   clue   —— 线索以什么形式出现（影响玩家怎么推理）
 *   escape —— 怎么才能离开（影响结局与通关条件）
 */
export const DIMENSIONS = [
  {
    id: 'reality',
    name: '现实层',
    world: '异常寄生在现实之上，只改变局部细节',
    sense: '地点仍是现实中会有的样子，异常只在一两处细节上露头（多出的门牌、写错日期的公告、重复出现的同一个人）',
    law: '日常规律基本成立；异常只把某个细节改坏，不改变整体物性',
    clue: '以现场记录、登记簿、监控时间、邻居口述等可现实核实的证据出现',
    escape: '只要发现并纠正那个被改坏的细节，异常就失去依托，从原路正常离开',
  },
  {
    id: 'mirror',
    name: '镜像层',
    world: '现实地点存在一份对应的镜像空间，两边细节互相牵制',
    sense: '眼前场景和现实几乎一样，但左右相反、文字是镜像的；被移动过的物件在两边的位置对不上',
    law: '镜像空间复现现实；现实里动一下，镜像里会滞后地跟着动一次',
    clue: '靠比对本侧与镜像侧的差异找线索；记下两侧位置关系比记住路线更可靠',
    escape: '让两侧的关键物件重新对上位置，出口出现在原本被自己挡住的那面墙',
  },
  {
    id: 'dream',
    name: '梦境层',
    world: '场景沿着某人的记忆与情绪重组，稳定的物件是唯一的路标',
    sense: '光线与季节可能在一句话之间变化；熟悉的家具摆错位置，但总有一样东西始终不动',
    law: '空间随记忆改变；每次突然转换之后，都会留下一个不变的参照物',
    clue: '线索来自情绪与记忆的残片（照片、声音、熟悉的气味），以及那个不动的参照物',
    escape: '找到并承认梦的主人真正在意的那件事，场景会自行让出一条路',
  },
  {
    id: 'timeslip',
    name: '时间夹层',
    world: '同一个地点叠着好几个时间片段，走过去就可能换了年代',
    sense: '同一个房间里家具的款式会突变；窗户外的树时有时无；墙上的日历可能倒退或跳年',
    law: '钟声或固定的报时切断时间片段；同一件物件的状态可以用来比对先后',
    clue: '比对同一物件的不同年代状态，用变化的方向推断自己在哪一层',
    escape: '找到一个在所有片段里都成立的东西作为锚点，顺着它回到进入时的那个时刻',
  },
  {
    id: 'rulebound',
    name: '规则层',
    world: '空间由一组可以查清的行为规则维持，理解规则就等于拿到了地图',
    sense: '地点本身平平无奇，但到处都是张贴的须知、值班表和口头禁忌',
    law: '规则一旦写下来就必然生效；违反必有可观察的后果，后果本身也是线索',
    clue: '线索藏在规则的措辞与新旧版本差异里，尤其是几条规则互相牵制的地方',
    escape: '找出规则之间没有覆盖的那条缝，从缝里离开；硬闯只会触发新规则',
  },
  {
    id: 'otherworld',
    name: '异界层',
    world: '地点在现实边界之外，但仍遵循可观察、可记录的规律',
    sense: '地形与生物不符合常识，却稳定地重复；天黑与天亮不按季节来',
    law: '异界有自己的周期与边界，边界是可见的，周期是可以掐着表记录的',
    clue: '靠记录周期、方向与边界的重复出现来建立规律，再反推出口',
    escape: '在周期回到某个特定节点时穿过边界；错过就要再等一轮',
  },
];

/** 前端下拉只需要 id + name + 一句说明 */
export function dimensionBrief() {
  return ALL_DIMENSIONS.map((d) => ({ id: d.id, name: d.name, world: d.world }));
}

export function findDimension(value) {
  if (!value) return null;
  return ALL_DIMENSIONS.find((d) => d.id === value || d.name === value) || null;
}

const GENRE_DIMENSIONS = [
  { id: 'city', name: '现代都市', world: '超凡力量已进入现代城市秩序，普通生活与武者体系并行', sense: '写出可辨认的现代设施、城市职业和武道体系相遇的具体现场', law: '力量等级、公共规则和城市设施共同限制行动；超凡能力不能无代价地解决一切', clue: '线索来自监控盲区、训练记录、执法流程、能量残留与人物选择', escape: '找出能力或制度的限制，在城市规则允许的窗口完成目标并撤离' },
  { id: 'martial-realm', name: '武道秘境', world: '被封存的武道空间按明确的试炼法则运行', sense: '秘境中的擂台、碑刻、机关与灵能设施体现成体系的武学传承', law: '境界差距、招式条件和场地结构决定胜负；每种强力招式都有可观察的破绽或代价', clue: '通过招式起手、气血节律、场地磨损和前人试炼记录推断破局方式', escape: '完成试炼要求或利用招式与场地之间的限制打开出口' },
  { id: 'mortal-realm', name: '凡俗界', world: '修行者隐于凡人社会，灵气与世俗秩序同时发挥作用', sense: '市镇、山野、宗族与坊市中能观察到灵气影响日常生活的具体痕迹', law: '修为受到灵气、法器、功法条件与身份关系限制，不能无代价地越阶解决问题', clue: '线索来自灵脉流向、符箓残痕、宗门文书、丹药反应与人物因果', escape: '厘清因果和修行限制，沿灵气节点或约定条件离开现场' },
  { id: 'sect-realm', name: '宗门洞天', world: '宗门内部洞天以门规、师承、阵法与修为共同维持', sense: '殿阁、灵田、藏经处与护山阵法呈现具体的修行生活和组织秩序', law: '阵法按阵眼和时辰运转，门规约束身份与行动；破阵需要可验证的阵理', clue: '比对阵纹、功法批注、值守交接与灵植变化来推断阵法和人物关系', escape: '找到阵法的生门或履行洞天认可的离开条件' },
  { id: 'ancient-realm', name: '上古遗境', world: '上古遗迹保存着一套已失传但仍按自身逻辑运作的天地秩序', sense: '遗迹建筑、法器、铭文和地貌变化都来自同一文明与修行体系', law: '禁制依照阵眼、灵气周期和修为门槛运行，触发与解除都应留下迹象', clue: '从残缺铭文、法器损耗、灵气涨落和历次探索记录还原禁制规律', escape: '补全禁制缺失的条件，或在灵气周期转换时通过遗境边界' },
];

const ALL_DIMENSIONS = [...DIMENSIONS, ...GENRE_DIMENSIONS];

/* ─────────────────────────────────────────── 难度 ───────────────────── */

/**
 * 难度只控制三件事：压力强度、后果可逆性、允不允许出现死亡倒计时这类硬压力。
 * 与维度完全正交——任何难度都可以配任何维度。
 *
 * 新手·微恐（level 微恐）是首次默认值，必须避免血腥、死亡倒计时和无法解释的惩罚。
 */
export const DIFFICULTIES = [
  {
    id: 'mild',
    name: '微恐',
    label: '新手·微恐',
    pressure: '不安与错位感为主，不使用惊吓、血腥或持续追击',
    consequence: '所有违背规则的后果都可观察、可挽回，最多让人迷路、失去一件物品或被迫回头重来',
    forbidden: ['血腥与身体伤害描写', '死亡倒计时', '没有任何提示就发生的惩罚', '无法通过观察验证的规则'],
    tone: '克制、具体、留白；恐怖来自"这里不对劲"而不是"这里很危险"',
    endingCount: [2, 2],
    // 难度决定档案体量：新手规则少、怪物少、分支少；噩梦反过来
    structure: { rulesMin: 3, rulesMax: 4, entitiesMin: 1, entitiesMax: 2, choicesMin: 2, choicesMax: 2 },
  },
  {
    id: 'thriller',
    name: '惊悚',
    label: '普通·惊悚',
    pressure: '有明确的威胁与时间压力，允许轻伤与失去退路',
    consequence: '部分后果不可撤销，但每一次惩罚前都要留下可被察觉的预警',
    forbidden: ['无预警的即死', '与已给线索矛盾的惩罚'],
    tone: '紧张、有推进感；让玩家在"再往前一步"和"现在回头"之间反复权衡',
    endingCount: [2, 3],
    structure: { rulesMin: 4, rulesMax: 5, entitiesMin: 2, entitiesMax: 3, choicesMin: 2, choicesMax: 3 },
  },
  {
    id: 'gloomy',
    name: '致郁',
    label: '困难·致郁',
    pressure: '威胁持续存在，代价落在记忆、关系或身份上，而不只是物品',
    consequence: '即使通关也要交出某种不可逆的东西；失败者未必死亡，但会失去重要的东西',
    forbidden: ['与规则无关的随机厄运', '纯粹为了恶心而写的细节'],
    tone: '压抑、缓慢下沉；让玩家在通关时明白自己付出了什么',
    endingCount: [3, 3],
    structure: { rulesMin: 5, rulesMax: 6, entitiesMin: 3, entitiesMax: 3, choicesMin: 3, choicesMax: 3 },
  },
  {
    id: 'nightmare',
    name: '极致',
    label: '噩梦·极致',
    pressure: '开局即处于不利位置，容错极低，选择之间互相排斥',
    consequence: '代价普遍不可逆，且往往要在两个都无法接受的结果之间选一个',
    forbidden: ['无法通过推理规避的必死结局', '规则前后不一致'],
    tone: '冷、狠、不给退路；但规则始终可学、可验、可对抗',
    endingCount: [3, 4],
    structure: { rulesMin: 6, rulesMax: 8, entitiesMin: 3, entitiesMax: 4, choicesMin: 3, choicesMax: 4 },
  },
];

export const DEFAULT_DIFFICULTY = 'mild';

export function findDifficulty(value) {
  if (!value) return null;
  return DIFFICULTIES.find((d) => d.id === value || d.name === value || d.label === value) || null;
}

export function difficultyBrief() {
  return DIFFICULTIES.map((d) => ({ id: d.id, name: d.name, label: d.label, tone: d.tone }));
}

/* ─────────────────────────────────────── 其余枚举 ───────────────────── */

export const FEAR_SOURCES = [
  '记忆与身份',
  '时间与因果',
  '空间与方向',
  '生态与生物',
  '经济与交易',
  '社会与制度',
  '信仰与仪式',
  '认知与现实',
];

/** 恐怖来源各自"怎么参与世界运转"，避免只写成一张告示牌 */
export const FEAR_ENGINES = {
  记忆与身份: '人物的记忆会被替换、丢失或互相矛盾；身份靠外物（签名、照片、习惯）才能确认',
  时间与因果: '事件按固定间隔重置或回响；先做的事会在之后某个时刻收到回音',
  空间与方向: '路线与地图彼此不一致，熟悉的房间会变多或错位',
  生态与生物: '土壤、植物、动物与天气组成一套持续循环的异常生态',
  经济与交易: '交换会改变记忆、身份或未来的经历；每一笔都有真实价格',
  社会与制度: '所有人遵守一套荒诞但自洽的共同制度，违规由集体执行',
  信仰与仪式: '仪式既是日常，也是异常得以延续的条件；缺席者会被自动补齐',
  认知与现实: '同一现场被不同人描述成互不相容的版本，只有一个版本能留下痕迹',
};

export const STYLES = ['中式恐怖', '日式怪谈', '克苏鲁', '无限流', '自定义', '都市怪谈'];
export const SIZES = ['小型副本', '中型副本', '大型副本'];
export const TYPES = ['恐怖探索', '规则怪谈', '解谜推理', '诡异都市', '生存种田'];

/** 地点 → 已存在的封面图，模型不返回图片，由这里决定用哪张 */
export const PLACES = [
  { name: '钟楼废墟', image: '/assets/covers/clocktower.webp' },
  { name: '荒弃校园', image: '/assets/covers/school-garden.webp' },
  { name: '地下长廊', image: '/assets/covers/endless-corridor.webp' },
  { name: '废弃婚堂', image: '/assets/covers/blood-wedding.webp' },
  { name: '失电街区', image: '/assets/covers/power-anomaly.webp' },
];

export const FALLBACK_IMAGES = [
  '/assets/covers/abandoned-village.webp',
  '/assets/covers/greenhouse.svg',
  '/assets/covers/market.svg',
  '/assets/covers/village.svg',
];

export function imageForPlace(place, genreId = 'horror') {
  const genre = findGenre(genreId);
  const hit = genre.places.find((p) => p.name === place);
  if (hit) return hit.image;
  // 自定义地点没有专属封面：按名字做个稳定哈希，保证同一地点每次用同一张图
  let h = 0;
  const text = String(place || '');
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  if (genre.id !== 'horror') return genre.image;
  return FALLBACK_IMAGES[h % FALLBACK_IMAGES.length];
}

export const TASKS = [
  '寻找遗失的钥匙',
  '寻找失踪居民',
  '收集特殊种子',
  '修复生产设施',
  '完成特殊交易',
  '调查异常生态',
  '建立临时据点',
];

/** 顶层题材配置：各题材拥有自己的地点、核心驱动力、目标与视觉方向。 */
export const GENRES = [
  {
    id: 'horror', name: '恐怖怪谈', icon: 'moon', image: '/assets/covers/clocktower.webp',
    description: '规则、异常与隐藏真相驱动的怪谈副本', sourceLabel: '恐怖来源',
    sources: FEAR_SOURCES, sourceEngines: FEAR_ENGINES, places: PLACES, tasks: TASKS, types: TYPES, styles: STYLES,
    dimensionIds: ['reality', 'mirror', 'dream', 'timeslip', 'rulebound', 'otherworld'],
    difficultyNames: { mild: '微恐', thriller: '惊悚', gloomy: '致郁', nightmare: '极致' },
    defaults: { dimension: 'reality', place: '钟楼废墟', source: '记忆与身份', task: '寻找遗失的钥匙', type: '恐怖探索', style: '中式恐怖' },
    resources: { sanity: '理智', clue: '线索', item: '残片', rule: '规矩', source: '异常' },
  },
  {
    id: 'urban_martial', name: '都市高武', icon: 'martial', image: '/assets/genres/urban-high-martial.webp',
    description: '现代城市秩序与可量化武道力量交锋', sourceLabel: '核心冲突',
    sources: ['武道等级差', '异兽灾害', '势力争夺', '资源配给', '执法边界', '秘境失控'],
    sourceEngines: {
      武道等级差: '境界差距决定基础优势，但招式启动、场地和资源条件可被观察并利用',
      异兽灾害: '异兽按可辨认的生态和袭击周期活动，城市防线与疏散流程影响局势',
      势力争夺: '武馆、财团、官方机构或地下组织围绕明确利益竞争，各方行动留下证据',
      资源配给: '灵能材料、药剂和训练名额受到制度限制，每次获取都伴随可见代价',
      执法边界: '超凡力量受城市法规和执法流程约束，行动选择会改变证据与责任归属',
      秘境失控: '秘境入口、能量潮汐和撤离窗口按固定规律变化，强行突破会付出明确代价',
    },
    places: ['超凡者训练中心', '旧城区地下擂台', '异兽隔离区', '城市防线哨站', '武道学院演武场', '秘境应急入口'].map((name) => ({ name, image: '/assets/genres/urban-high-martial.webp' })),
    tasks: ['护送觉醒者撤离', '查明异兽入侵源头', '争夺限量修炼资源', '完成武馆晋级试炼', '封闭失控秘境入口', '取回行动记录与证据'],
    types: ['城市调查', '武道试炼', '异兽生存', '势力博弈', '秘境探索'],
    styles: ['现代武道', '赛博武道', '热血竞技', '城市暗战'],
    dimensionIds: ['city', 'martial-realm', 'otherworld', 'timeslip', 'mirror', 'reality'],
    difficultyNames: { mild: '入门', thriller: '进阶', gloomy: '危局', nightmare: '绝境' },
    defaults: { dimension: 'city', place: '超凡者训练中心', source: '武道等级差', task: '完成武馆晋级试炼', type: '武道试炼', style: '现代武道' },
    resources: { sanity: '战意', clue: '情报', item: '战利品', rule: '战术', source: '冲突' },
  },
  {
    id: 'cultivation', name: '修仙玄幻', icon: 'cultivation', image: '/assets/genres/cultivation-xianxia.webp',
    description: '功法、境界、因果与天地灵脉构成修行世界', sourceLabel: '核心因果',
    sources: ['功法反噬', '宗门因果', '灵脉枯竭', '法器认主', '境界瓶颈', '上古禁制'],
    sourceEngines: {
      功法反噬: '功法按明确的行气次序运转，错漏会留下可观察的经脉、灵息或环境反应',
      宗门因果: '师承、门规和利益关系持续影响人物选择，承诺与违约都有具体后果',
      灵脉枯竭: '灵气沿固定脉络和周期流动，抽取、堵塞或转移都会改变周遭现象',
      法器认主: '法器根据灵力、誓约或旧主印记回应，认主条件可以通过试验确认',
      境界瓶颈: '修行者受境界、心境和资源制约，突破有前兆且要付出可感知代价',
      上古禁制: '禁制依照阵眼、时辰和修为门槛运行，找到缺失条件才能安全解除',
    },
    places: ['青崖宗外门', '云海试剑台', '废弃灵石矿脉', '上古洞府入口', '边境修士坊市', '封印古战场'].map((name) => ({ name, image: '/assets/genres/cultivation-xianxia.webp' })),
    tasks: ['护送灵药返回宗门', '查明灵脉枯竭原因', '通过外门晋升试炼', '寻回失落的本命法器', '破解洞府禁制取回玉简', '完成师门交付的因果委托'],
    types: ['宗门试炼', '洞府探秘', '修行突破', '因果调查', '秘境生存'],
    styles: ['古典仙侠', '东方玄幻', '水墨志怪', '山海异闻'],
    dimensionIds: ['mortal-realm', 'sect-realm', 'ancient-realm', 'otherworld', 'timeslip', 'dream'],
    difficultyNames: { mild: '初窥', thriller: '精进', gloomy: '险境', nightmare: '绝境' },
    defaults: { dimension: 'mortal-realm', place: '青崖宗外门', source: '功法反噬', task: '通过外门晋升试炼', type: '宗门试炼', style: '古典仙侠' },
    resources: { sanity: '心神', clue: '悟机', item: '灵物', rule: '法则', source: '因果' },
  },
];

export function findGenre(value) {
  return GENRES.find((genre) => genre.id === value || genre.name === value) || GENRES[0];
}

export function genreBrief() {
  return GENRES.map(({ id, name, icon, image, description, sourceLabel, sources, places, tasks, types, styles, dimensionIds, defaults, resources, difficultyNames }) => ({
    id, name, icon, image, description, sourceLabel, sources,
    places: places.map((place) => place.name), tasks, types, styles, dimensionIds, defaults, resources, difficultyNames,
  }));
}

export function difficultyForGenre(difficulty, genre) {
  if (!difficulty || genre?.id === 'horror') return difficulty;
  const name = genre?.difficultyNames?.[difficulty.id] || difficulty.name;
  const labels = genre?.id === 'cultivation'
    ? { mild: '初窥·稳步', thriller: '精进·常规', gloomy: '险境·高压', nightmare: '绝境·极限' }
    : { mild: '入门·低压', thriller: '进阶·标准', gloomy: '高压·危局', nightmare: '极限·绝境' };
  return {
    ...difficulty,
    name,
    label: labels[difficulty.id] || name,
    tone: '以清晰的行动目标和可验证的机制推进情节，难度由信息、资源与代价共同决定',
    pressure: difficulty.id === 'mild' ? '低压力探索，留有充足时间观察和撤离' : difficulty.pressure,
    consequence: difficulty.id === 'mild'
      ? '错误选择会造成可恢复的资源损失，不使用无提示的致命惩罚'
      : '每项重大能力、资源和关系变化都要付出可感知且可追踪的代价',
    forbidden: ['无预警的致命后果', '无代价越阶解决所有问题', '无法通过观察验证的机制'],
  };
}

/* ─────────────────────────────────────────── 表单默认值 ─────────────── */

/**
 * 首次打开必须是「新手·微恐」+「现实层」。
 * 这里写成常量而不是散落在页面里，改默认值只改这一处。
 */
export const DEFAULTS = {
  difficulty: 'mild',
  dimension: 'reality',
  size: '中型副本',
  style: '中式恐怖',
  type: '恐怖探索',
  fear: '记忆与身份',
  task: '寻找遗失的钥匙',
  place: '钟楼废墟',
};
