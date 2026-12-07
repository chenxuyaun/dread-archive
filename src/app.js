const root = document.querySelector("#view-root");
const toast = document.querySelector("#toast");
const crumb = document.querySelector("#crumb-current");

const icon = (name) => {
  const paths = {
    plus: '<path d="M12 5v14M5 12h14"/>',
    dice: '<rect x="4" y="4" width="16" height="16" rx="2"/><circle cx="8" cy="8" r=".8" fill="currentColor" stroke="none"/><circle cx="16" cy="8" r=".8" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r=".8" fill="currentColor" stroke="none"/><circle cx="8" cy="16" r=".8" fill="currentColor" stroke="none"/><circle cx="16" cy="16" r=".8" fill="currentColor" stroke="none"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="1"/><path d="M16 8V5H5v11h3"/>',
    bookmark: '<path d="M6 4.5h12v16l-6-3.8-6 3.8z"/>',
    refresh: '<path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.6 9A7 7 0 0 1 18 6l2 6M4 12l2 6a7 7 0 0 0 12.4-3"/>',
    eye: '<path d="M2.5 12s3.4-5.5 9.5-5.5 9.5 5.5 9.5 5.5-3.4 5.5-9.5 5.5S2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.5"/>',
    search: '<circle cx="10.8" cy="10.8" r="6.3"/><path d="m16 16 4 4"/>',
    warning: '<path d="m12 3 9 16H3L12 3Z"/><path d="M12 9v4M12 16h.01"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    seed: '<path d="M19 4c-7.5.2-12.8 3.5-14 10.3 6.7.4 11.7-3.1 14-10.3Z"/><path d="M5 20c3.1-5.7 6.7-9.4 12.4-13"/>',
    moon: '<path d="M19.8 14.1A8 8 0 0 1 9.9 4.2 8.1 8.1 0 1 0 19.8 14Z"/><path d="M15.2 4.5v3M13.7 6h3"/>',
    market: '<path d="M4 9.5h16l-1.3-5H5.3L4 9.5ZM5.5 9.5V20h13V9.5M9 20v-6h6v6"/><path d="M4 9.5c0 1.2.8 2 2 2s2-.8 2-2c0 1.2.8 2 2 2s2-.8 2-2c0 1.2.8 2 2 2s2-.8 2-2c0 1.2.8 2 2 2s2-.8 2-2"/>',
    file: '<path d="M5 3.5h9l5 5V20H5zM14 3.5v5h5M8 12h8M8 15.5h6"/>',
    lock: '<rect x="4.5" y="10" width="15" height="10" rx="1"/><path d="M7.5 10V7a4.5 4.5 0 0 1 9 0v3M12 14v2"/>',
    layers: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5M3 16l9 5 9-5"/>',
    pulse: '<path d="M3 12h4l2.2-6 4.2 12 2.1-6H21"/>',
    book: '<path d="M4 5c2.8-1.2 5.3-.8 8 1.2V20c-2.7-2-5.2-2.4-8-1.2zM20 5c-2.8-1.2-5.3-.8-8 1.2V20c2.7-2 5.2-2.4 8-1.2z"/>',
    link: '<path d="M10 13.5a3.5 3.5 0 0 0 5 0l3-3a3.5 3.5 0 0 0-5-5l-1.5 1.5"/><path d="M14 10.5a3.5 3.5 0 0 0-5 0l-3 3a3.5 3.5 0 0 0 5 5L12.5 17"/>',
    martial: '<path d="M3 20h18M5 20v-7l3-3 4 3 4-5 3 2v10M8 10V5l4-2 4 2v3"/><path d="M10 7h4M12 5v4"/>',
    cultivation: '<path d="m3 20 6-9 3 4 3-7 6 12H3Z"/><path d="M8 7c1.1-1.8 2.4-2.7 4-2.7S14.9 5.2 16 7M10 19c.5-2 1.2-3 2-3s1.5 1 2 3"/>',
  };
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${paths[name] || paths.file}</svg>`;
};

const records = [
  {
    id: "CASE-001",
    title: "永不停歇的钟楼",
    place: "钟楼废墟",
    dimension: "现实层",
    fear: "时间与因果",
    task: "寻找遗失的钥匙",
    type: "恐怖探索",
    size: "中型副本",
    difficulty: "微恐",
    style: "中式恐怖",
    image: "/assets/covers/clocktower.webp",
    label: "钟楼档案 · 新手副本",
    intro: "这座旧钟楼每到午夜都会响起一段轻柔的旋律。陪夜班管理员找到遗失的钥匙，再沿着月光回到门厅。",
    mechanism: "钟楼每隔十三分钟会把走廊恢复原样；窗边的月光会标记通往门厅的正确方向。",
    truth: "旋律来自老钟匠留下的报时机关，他每天检查钟楼，确认晚归的人都能安全回家。",
    reward: "一把黄铜钥匙、一张手绘路线图",
    cost: "离开后，你会记得一段轻柔的钟声。",
    rules: [
      "第一声钟响时，先查看门厅的值班簿。",
      "沿着窗边有月光的楼梯下行，会回到门厅。",
      "听见熟悉的旋律时，跟着走廊里的灯光前进。",
    ],
  },
  {
    id: "CASE-052",
    title: "诱饵的校园",
    place: "荒弃校园",
    dimension: "规则层",
    fear: "信仰与仪式",
    task: "收集特殊种子",
    type: "规则怪谈",
    size: "中型副本",
    difficulty: "惊悚",
    style: "中式恐怖",
    image: "/assets/covers/school-garden.webp",
    label: "校园异闻 · 惊悚副本",
    intro: "荒废多年的校园每晚都会亮起一间教室。操场边的花圃里，长着一株从未登记过的植物。",
    mechanism: "广播会在熄灯后点名；被叫到的人必须回到自己的座位，否则整栋楼会多出一间教室。",
    truth: "花圃里埋着的不是种子，而是最后一届学生没有交上的点名册。",
    reward: "异种花籽、被涂改的点名册",
    cost: "离开校园后，你的名字仍会出现在晚自习名单里。",
    rules: [
      "晚自习开始后，不要走进仍然亮着灯的教室。",
      "操场广播点名时，不要替缺席的人回答。",
      "花圃里新长出的植物，只能在天亮前移走。",
    ],
  },
  {
    id: "CASE-063",
    title: "无尽回廊",
    place: "地下长廊",
    dimension: "镜像层",
    fear: "空间与方向",
    task: "寻找失踪居民",
    type: "解谜推理",
    size: "小型副本",
    difficulty: "困难",
    style: "克苏鲁",
    image: "/assets/covers/endless-corridor.webp",
    label: "空间异变 · 困难副本",
    intro: "地铁末班车停在一座不存在的站台。出口指示牌始终指向身后，墙上却不断出现新的门。",
    mechanism: "走廊会复制最近一次被描述的方向；说出口的路线，会成为下一段路的墙壁。",
    truth: "失踪乘客并没有离开，他们仍在每一扇被打开的门后等车。",
    reward: "一张无法对照现实的线路图、一枚旧站牌",
    cost: "回到地面后，你仍会在梦里听到报站声。",
    rules: [
      "不要沿着最近一块指示牌的方向前进。",
      "听到列车进站时，先确认轨道上是否有影子。",
      "不要打开同一侧连续出现的第三扇门。",
    ],
  },
  {
    id: "CASE-078",
    title: "血色婚仪",
    place: "废弃婚堂",
    dimension: "规则层",
    fear: "社会与制度",
    task: "调查异常生态",
    type: "规则怪谈",
    size: "大型副本",
    difficulty: "极致",
    style: "中式恐怖",
    image: "/assets/covers/blood-wedding.webp",
    label: "民俗禁仪 · 极致副本",
    intro: "山中的婚堂已空置百年，红轿却会在每个月圆之夜准时出现在正门前。",
    mechanism: "仪式会自动补齐缺席者；被写进礼单的人，都会被当作新郎或新娘。",
    truth: "婚堂等待的不是一对新人，而是替整座村庄完成最后一次送别。",
    reward: "褪色礼单、仪式铜铃、村庄族谱",
    cost: "你的名字将永远留在婚堂的宾客席上。",
    rules: [
      "迎亲队伍出发后，不要从轿帘里向外张望。",
      "礼单上的空白不能写入活人的名字。",
      "听见有人敲喜轿时，不要回应。",
    ],
  },
  {
    id: "CASE-091",
    title: "电梯异界",
    place: "失电街区",
    dimension: "异界层",
    fear: "认知与现实",
    task: "修复生产设施",
    type: "生存种田",
    size: "中型副本",
    difficulty: "惊悚",
    style: "都市怪谈",
    image: "/assets/covers/power-anomaly.webp",
    label: "城市异常 · 惊悚副本",
    intro: "整片街区在雷雨夜突然断电，只有一栋旧公寓的电梯还在运行。它每次停靠，楼层数字都会少一个。",
    mechanism: "电梯记录乘客说出的目的地，并把每个目的地从现实楼层中删除。",
    truth: "公寓没有地下室，所有消失的楼层都被折叠进了电梯井。",
    reward: "旧式电路图、可重复使用的应急电源",
    cost: "你家门牌上的楼层数字，开始变得模糊。",
    rules: [
      "电梯停在没有数字的楼层时，不要走出去。",
      "不要按下已经熄灭的楼层按钮。",
      "电梯里若有第二个倒影，不要寻找镜面来源。",
    ],
  },
];

/**
 * 预设样例的「关键选择 / 结局」补充。
 *
 * 原来 5 份样例只有规则和真相，没有选择与结局；而生成结果一定有这两个字段。
 * 单独放在这里、运行时合并，比直接改上面 5 个大对象更少出错，
 * 也让"预设样例"和"模型生成"走同一套渲染。
 */
const sampleExtras = {
  "CASE-001": {
    keyChoices: [
      { choice: "按旋律的指引走向钟室，还是先回门厅核对值班簿", consequence: "先核对值班簿会得到今天的真实日期；直接去钟室会让你在十三分钟的循环里多待一轮。" },
      { choice: "带走黄铜钥匙，还是把它留在原处", consequence: "带走钥匙，回程的门会为你多开一次；留下钥匙，钟楼的报时机关此后不再为你响。" },
    ],
    endings: [
      { title: "准点离场", condition: "在第二次报时前核对完值班簿并从有月光的楼梯下行", text: "你推开侧门，街上的路灯刚好亮起。回头看，钟楼的指针停在正确的位置上，像从来没有走过。" },
      { title: "多出来的一轮", condition: "在钟室里停留超过一个完整的十三分钟周期", text: "旋律第三次响起时，你发现自己站在门厅，手里握着值班簿。簿子上今天的日期被改了三次。" },
    ],
  },
  "CASE-052": {
    keyChoices: [
      { choice: "替缺席的人回答点名，还是保持沉默", consequence: "替答会顶替那个人的位置，你会被记进名单；沉默则让整栋楼多出一间教室。" },
      { choice: "天亮前移走花圃里的新植物，还是记录它的位置", consequence: "移走会中止异常扩散，但你带不走种子；记录能保住线索，代价是它继续生长。" },
    ],
    endings: [
      { title: "名单之外", condition: "全程不替任何人回答，天亮前离开操场", text: "晨读铃响的时候你已经站在校门外。名单上的名字少了一个，正是你自己的。" },
      { title: "第七间教室", condition: "在亮着灯的教室门口停留超过一次点名", text: "走廊尽头多出一扇门。门牌上写着你的班级，座位表上有一个空位，等你坐下。" },
    ],
  },
  "CASE-063": {
    keyChoices: [
      { choice: "说出要走的路线，还是把方向记在心里", consequence: "说出来会让那条路变成下一段的墙；不说则只能靠记性，走错一次就重来。" },
      { choice: "打开第三扇同侧的门，还是继续往前走", consequence: "开门能见到失踪者，但你会被留在门后；往前走保住自己，线索却断在这里。" },
    ],
    endings: [
      { title: "重新报站", condition: "始终不描述方向，并在列车进站时确认轨道上没有影子", text: "末班车停在一个有名字的站台。站牌上的字你从没见过，但它确实出现在线路图的末端。" },
      { title: "等车的乘客", condition: "打开同一侧连续出现的第三扇门", text: "门后是站台。所有人都在等车，没有人回头。你听见广播叫到自己的名字，然后是下一班。" },
    ],
  },
  "CASE-078": {
    keyChoices: [
      { choice: "在礼单空白处写下自己的名字，还是留白", consequence: "写下就会被当作新人补齐仪式；留白则必须找到另一位缺席者代替。" },
      { choice: "回应喜轿外的敲击，还是等队伍走过去", consequence: "回应会让迎亲队伍停下并转向你；等待能保住自己，但铜铃会在夜里继续响。" },
    ],
    endings: [
      { title: "送别完成", condition: "让礼单上的每一个名字都有对应的送别，且不写活人", text: "红轿在月落前离开山口。婚堂的灯一盏盏灭掉，最后一盏灭的时候，族谱上多了一行小字。" },
      { title: "宾客席", condition: "在礼单上写下自己的名字", text: "你坐在宾客席上，看着轿子进门。没有人觉得奇怪——席位上一直有你的名字。" },
    ],
  },
  "CASE-091": {
    keyChoices: [
      { choice: "说出自家楼层让电梯记下，还是说一个不存在的数字", consequence: "说出真实楼层会让它从现实中消失；说假的则保住房子，但你回不去那一层。" },
      { choice: "修好应急电源，还是先用它照明下楼", consequence: "修好能恢复整栋楼的供电并破除异常；先用掉则只能在黑暗里再走一次。" },
    ],
    endings: [
      { title: "来电", condition: "在电梯记录更多楼层之前修复主电路", text: "整栋楼的灯同时亮起。电梯停在正确的楼层，门开的时候，走廊尽头有人正在等电梯。" },
      { title: "少掉的那一层", condition: "让电梯记下三个以上的真实楼层", text: "雷雨停了。你走到家门口，发现门牌上的楼层数字被磨掉了，邻居说这一层从来不存在。" },
    ],
  },
};

records.forEach((record) => Object.assign(record, sampleExtras[record.id] || {}));

const fearSources = ["记忆与身份", "时间与因果", "空间与方向", "生态与生物", "经济与交易", "社会与制度", "信仰与仪式", "认知与现实"];
const genreProfiles = {
  horror: {
    id: "horror", name: "恐怖怪谈", icon: "moon", image: "/assets/covers/clocktower.webp", description: "规则、异常与隐藏真相驱动的怪谈副本",
    sourceLabel: "恐怖来源", sources: fearSources, places: ["钟楼废墟", "荒弃校园", "地下长廊", "废弃婚堂", "失电街区"],
    tasks: ["寻找遗失的钥匙", "寻找失踪居民", "收集特殊种子", "修复生产设施", "完成特殊交易", "调查异常生态", "建立临时据点"],
    types: ["恐怖探索", "规则怪谈", "解谜推理", "诡异都市", "生存种田"], styles: ["中式恐怖", "日式怪谈", "克苏鲁", "无限流", "自定义", "都市怪谈"],
    dimensions: ["现实层", "镜像层", "梦境层", "时间夹层", "规则层", "异界层"],
    defaults: { dimension: "现实层", place: "钟楼废墟", fear: "记忆与身份", task: "寻找遗失的钥匙", type: "恐怖探索", style: "中式恐怖" },
  },
  urban_martial: {
    id: "urban_martial", name: "都市高武", icon: "martial", image: "/assets/genres/urban-high-martial.webp", description: "现代城市秩序与可量化武道力量交锋",
    sourceLabel: "核心冲突", sources: ["武道等级差", "异兽灾害", "势力争夺", "资源配给", "执法边界", "秘境失控"],
    places: ["超凡者训练中心", "旧城区地下擂台", "异兽隔离区", "城市防线哨站", "武道学院演武场", "秘境应急入口"],
    tasks: ["护送觉醒者撤离", "查明异兽入侵源头", "争夺限量修炼资源", "完成武馆晋级试炼", "封闭失控秘境入口", "取回行动记录与证据"],
    types: ["城市调查", "武道试炼", "异兽生存", "势力博弈", "秘境探索"], styles: ["现代武道", "赛博武道", "热血竞技", "城市暗战"],
    dimensions: ["现代都市", "武道秘境", "异界层", "时间夹层", "镜像层", "现实层"],
    defaults: { dimension: "现代都市", place: "超凡者训练中心", fear: "武道等级差", task: "完成武馆晋级试炼", type: "武道试炼", style: "现代武道" },
  },
  cultivation: {
    id: "cultivation", name: "修仙玄幻", icon: "cultivation", image: "/assets/genres/cultivation-xianxia.webp", description: "功法、境界、因果与天地灵脉构成修行世界",
    sourceLabel: "核心因果", sources: ["功法反噬", "宗门因果", "灵脉枯竭", "法器认主", "境界瓶颈", "上古禁制"],
    places: ["青崖宗外门", "云海试剑台", "废弃灵石矿脉", "上古洞府入口", "边境修士坊市", "封印古战场"],
    tasks: ["护送灵药返回宗门", "查明灵脉枯竭原因", "通过外门晋升试炼", "寻回失落的本命法器", "破解洞府禁制取回玉简", "完成师门交付的因果委托"],
    types: ["宗门试炼", "洞府探秘", "修行突破", "因果调查", "秘境生存"], styles: ["古典仙侠", "东方玄幻", "水墨志怪", "山海异闻"],
    dimensions: ["凡俗界", "宗门洞天", "上古遗境", "异界层", "时间夹层", "梦境层"],
    defaults: { dimension: "凡俗界", place: "青崖宗外门", fear: "功法反噬", task: "通过外门晋升试炼", type: "宗门试炼", style: "古典仙侠" },
  },
};
const genreCardMarkup = (selected) => `<section class="genre-picker" aria-label="选择题材"><div class="genre-picker-heading"><span>选择副本题材</span><small>WORLD / 01</small></div><div class="genre-card-grid">${Object.values(genreProfiles).map((genre) => `<button class="genre-card" type="button" data-group="genre" data-value="${genre.id}" aria-pressed="${selected === genre.id}" style="--genre-image:url('${genre.image}')"><span class="genre-card-icon">${icon(genre.icon)}</span><strong>${esc(genre.name)}</strong><small>${esc(genre.description)}</small></button>`).join("")}</div></section>`;
const difficultyKeys = ["mild", "thriller", "gloomy", "nightmare"];
const difficultyNamesByGenre = {
  horror: { mild: "微恐", thriller: "惊悚", gloomy: "致郁", nightmare: "极致" },
  urban_martial: { mild: "入门", thriller: "进阶", gloomy: "危局", nightmare: "绝境" },
  cultivation: { mild: "初窥", thriller: "精进", gloomy: "险境", nightmare: "绝境" },
};
const difficultyLabelsByGenre = {
  horror: { mild: "新手·微恐", thriller: "普通·惊悚", gloomy: "困难·致郁", nightmare: "噩梦·极致" },
  urban_martial: { mild: "入门·低压", thriller: "进阶·标准", gloomy: "高压·危局", nightmare: "极限·绝境" },
  cultivation: { mild: "初窥·稳步", thriller: "精进·常规", gloomy: "险境·高压", nightmare: "绝境·极限" },
};
const difficultyIdFromRecord = (record = {}) => record.difficultyId || ({ 微恐: "mild", 惊悚: "thriller", 致郁: "gloomy", 困难: "gloomy", 极致: "nightmare" }[record.difficulty] || "mild");
const difficultyNameFor = (genre, id) => difficultyNamesByGenre[genre]?.[id] || difficultyNamesByGenre.horror[id] || "微恐";
const difficultyDisplayLabel = (record = {}) => difficultyLabelsByGenre[record.genre || "horror"]?.[difficultyIdFromRecord(record)] || record.difficulty || "微恐";
const dimensionDescriptions = {
  "现实层": "异常藏在熟悉的日常细节里，线索可通过现场记录核实。",
  "镜像层": "现实地点有对应的镜像空间，细节差异会留下通路线索。",
  "梦境层": "场景沿着记忆与情绪变化，熟悉的物件可以作为稳定路标。",
  "时间夹层": "同一地点叠着不同时间片段，观察前后差异即可找到线索。",
  "规则层": "空间由一组可查明的行为规则维持，理解规则就能推断出口。",
  "异界层": "地点位于现实边界之外，但仍遵循可观察、可记录的规律。",
  "现代都市": "武道力量进入城市生活，公共秩序、技术设施与超凡者共同影响行动。",
  "武道秘境": "试炼空间按武学、场地和能量条件运行，招式与破绽都能观察验证。",
  "凡俗界": "修行者隐于世俗生活，灵脉、宗族与坊市共同构成因果网络。",
  "宗门洞天": "门规、师承、阵法与修为维持一处可探索的宗门空间。",
  "上古遗境": "遗迹禁制仍按阵眼、灵气周期和修为门槛运转。",
};
const dimensionMechanisms = {
  "现实层": "日常规律仍然成立，异常只改变局部细节。",
  "镜像层": "镜像区域会复现现实物件；被移动的物件会留下出口线索。",
  "梦境层": "空间会随记忆变化，但每次转换都会保留一个稳定参照物。",
  "时间夹层": "钟声触发时间片段切换，同一物件能帮助比对先后变化。",
  "规则层": "空间依照明确规则变化，记录行动就能推断出口。",
  "异界层": "异界区域有可观察的边界，跟踪环境变化能找到回程路径。",
  "现代都市": "境界和招式条件受城市制度、能量资源与公共设施共同限制。",
  "武道秘境": "招式起手和场地磨损暴露出破绽，利用限制才能通过试炼。",
  "凡俗界": "灵气沿灵脉周期流动，宗门承诺和世俗身份也会改变可选路径。",
  "宗门洞天": "阵法依照阵眼与时辰运转，门规决定身份可进入的区域。",
  "上古遗境": "禁制依照阵眼、灵气周期和修为门槛运转。",
};
const caseSizes = ["小型副本", "中型副本", "大型副本"];

/**
 * 每个难度会生成多大的档案。
 *
 * 与 server/catalog.mjs 的 structure 保持一致——数字变了要两边一起改，
 * selftest 里有用例盯着（"提示词按难度给出规则区间"）。
 */
const fearLevelShapes = {
  微恐: { rules: "3-4", entities: "1-2", choices: "2", endings: "2" },
  惊悚: { rules: "4-5", entities: "2-3", choices: "2-3", endings: "2-3" },
  致郁: { rules: "5-6", entities: "3", choices: "3", endings: "3" },
  极致: { rules: "6-8", entities: "3-4", choices: "3-4", endings: "3-4" },
};

function difficultyShapeText(level) {
  const shape = fearLevelShapes[difficultyNameFor("horror", level)] || fearLevelShapes[level] || fearLevelShapes["微恐"];
  return `规则 ${shape.rules} 条 · 实体 ${shape.entities} 个 · 抉择 ${shape.choices} 条 · 结局 ${shape.endings} 个`;
}
let currentSettings = { genre: "horror", type: ["恐怖探索"], level: "mild", size: "中型副本", style: "中式恐怖", dimension: "现实层", place: "钟楼废墟", fear: "记忆与身份", task: "寻找遗失的钥匙" };
let currentRecord = structuredClone(records[0]);
let toastTimer;

function settingsFromRecord(record = {}) {
  const profile = genreProfiles[record.genre] || genreProfiles.horror;
  const dimension = profile.dimensions.includes(record.dimension) ? record.dimension : profile.defaults.dimension;
  return {
    genre: profile.id,
    type: String(record.type || profile.defaults.type).split(" · "),
    level: difficultyIdFromRecord(record),
    size: record.size || "中型副本",
    style: profile.styles.includes(record.style) ? record.style : profile.defaults.style,
    dimension,
    place: profile.places.includes(record.place) ? record.place : profile.defaults.place,
    fear: profile.sources.includes(record.fear) ? record.fear : profile.defaults.fear,
    task: profile.tasks.includes(record.task) ? record.task : profile.defaults.task,
  };
}

function genrePreviewRecord(profile) {
  if (profile.id === "horror") return structuredClone(records[0]);
  const dimension = profile.defaults.dimension;
  const martial = profile.id === "urban_martial";
  return {
    ...records[0], id: `PREVIEW-${profile.id}`, genre: profile.id,
    title: martial ? "第七号训练场" : "云海试剑台",
    place: profile.defaults.place, dimension, fear: profile.defaults.fear, task: profile.defaults.task,
    type: profile.defaults.type, style: profile.defaults.style,
    image: profile.image, label: `${profile.name} · 题材预览`,
    intro: martial
      ? "夜间训练结束后，武道学院的林教练发现第七号场地的计分屏仍在刷新。最后一名学员的成绩每隔九分钟上升一阶，门禁记录却显示场内无人。你需要在巡查队到来前查清原因。"
      : "外门弟子沈砚奉命去云海试剑台取回一枚断裂的玉简。每当山风穿过三座石环，台阶上的阵纹就会亮起一层；昨夜留守弟子的名牌仍挂在入口，灵灯却少了一盏。",
    mechanism: martial
      ? "训练场的模拟阵列每九分钟重置一次，计分屏记录的是阵列上一轮残留的气劲。关闭主阵会停止刷新，但必须先从地面刻痕找出安全断路顺序。"
      : "试剑台的三座石环按风向依次聚拢灵气，玉简每次只显出一行阵纹。若按错误次序注入灵力，石阶会退回入口；日影和石环缺口可以验证当前顺序。",
    truth: martial
      ? "阵列保留了毕业学员最后一次演练数据，维修人员为省时跳过了清空步骤。残余气劲持续喂给计分屏，误把空场识别成新的挑战者。"
      : "沈砚的师兄曾在试剑台留下未完成的护阵誓约。玉简每次显出一行，是誓约阵眼按风向依次校验；缺失的灵灯对应他没有归还的本命灯芯。",
    rules: martial
      ? ["计分屏跳阶时先记录地面三道气劲刻痕。", "主阵未停前不要同时触碰两侧铜柱。", "巡查门禁亮红灯时沿灰线退出训练区。"]
      : ["石环缺口朝向山谷时，只能向玉简注入一缕灵力。", "阵纹亮到第三层后先核对日影，再踏上石阶。", "入口灵灯少于三盏时不可触碰正中的剑柄。"],
    entities: martial
      ? [{ name: "复演武者", form: "训练阵列投射出的半透明人影，护腕亮起时会复现上次学员的起手动作。", behavior: "沿场地边缘重复同一套进攻，收势后停顿两秒。", tell: "右肩蓄力比左肩早半拍，地面刻痕也指向它的攻击侧。" }]
      : [{ name: "守阵剑侍", form: "石台边的青衣剑侍由阵纹凝成，衣袖下露出一截缺口相同的旧剑穗。", behavior: "只在石环转亮后移动，沿顺时针方向巡过三座阵眼。", tell: "它经过西侧阵眼时，剑穗会短暂朝逆风方向垂下。" }],
    reward: martial ? "训练阵列的完整行动记录与一枚武馆徽章" : "记有护阵次序的玉简与一枚旧剑穗",
    cost: martial ? "离场后一天内无法稳定输出全力一击" : "离开后本命灵力会暂时与试剑台保持共鸣",
    keyChoices: martial
      ? [{ choice: "先关掉主阵保存现场，还是立刻切断能量供给", consequence: "保存会留下完整证据但让复演武者再行动一轮；断能能保护巡查队，却会损坏训练记录。" }]
      : [{ choice: "先补上玉简缺失的阵纹，还是带着现有线索退出", consequence: "补纹有机会让剑侍停下，但会消耗本命灵力；先退出能保住修为，却无法取回完整誓约。" }],
    endings: martial
      ? [
          { title: "阵列归零", condition: "看清情报并按战术行动后关闭主阵", text: "最后一道气劲散去，计分屏停在毕业学员留下的成绩。你把行动记录交给学院，巡查队撤下封锁线，场地终于恢复正常。" },
          { title: "空场挑战者", condition: "冒进强攻主阵并让复演继续", text: "红灯熄灭时阵列也停止了，但训练记录被一并清空。第二天学院通报系统故障，只有你的护腕上留着一道无法解释的灼痕。" },
        ]
      : [
          { title: "誓约归位", condition: "悟出阵眼次序并依照功法补全玉简", text: "石环一座座沉入云海，玉简补出师兄留下的最后一笔。守阵剑侍收剑退回石台，你带着完整誓约返回宗门。" },
          { title: "灵力留痕", condition: "冒进强行破阵并带走残缺玉简", text: "洞天把你送回入口，玉简只剩半页。剑侍没有追来，但你的灵力每逢山风转向都会短暂回应远处的阵铃。" },
        ],
    source: "preview",
  };
}

// 新题材各附一份可试玩样章，让用户能先看结构与手感，再决定要不要生成。
records.push(genrePreviewRecord(genreProfiles.urban_martial), genrePreviewRecord(genreProfiles.cultivation));

/* ─────────────────────────────────────────────────────────────────────
   生成服务接入
   ─────────────────────────────────────────────────────────────────────
   三件事必须说清：
   1. 模型 Key 不在这里。前端只调用同源的 /api/generate，Key 在服务端环境变量。
   2. 服务端没配置时页面进入「演示模式」：表单照常可用，生成回退到预设样例，
      并明确告诉用户这是演示，不假装调用过模型。
   3. 生成要有加载/成功/空/超时/错误状态，可取消可重试，且用户填的参数不丢。
   ───────────────────────────────────────────────────────────────────── */

const GENERATE_TIMEOUT_MS = 320000; // 略大于服务端上游超时（默认 300s）
const HISTORY_KEY = "qilu-history";
const SAVED_KEY = "qilu-saved-cases";
/** 首次访问引导：看过就记一笔，不再打扰 */
const WELCOME_KEY = "qilu-welcomed";
const HISTORY_LIMIT = 30;

/** ready=null 未探测 / true 已接入 / false 演示模式 */
let serviceState = { ready: null, model: "", imageQueueLength: 0 };
/** 预览双视角：creator（创作者档案） | player（玩家探索防剧透） */
let previewPerspective = "creator";
/** 档案库子视图：cases（副本档案库） | vault（世界观资产库） */
let casebookTab = "cases";
/** 工作台参数锁：随机时保留已锁定的维度/风格/类型 */
const lockedParams = new Set();
let caseAuditorMod = null;
async function ensureCaseAuditor() {
  if (!caseAuditorMod) caseAuditorMod = await import("/case-auditor.mjs");
  return caseAuditorMod;
}
let inflight = null;
// 用户可能切到别的页面等结果；记住"上一次在后台生成完的标题"
let lastFinishedTitle = "";
let lastFinishedShown = false;

/* ─────────────────────────────────────────────────────────────────────
   账号与云端副本
   ─────────────────────────────────────────────────────────────────────
   - 未登录：生成和浏览照常可用，收藏与历史存在本浏览器（localStorage）。
   - 已登录：副本身份落到服务端，按账号隔离；配图也在服务端生成，
     每张图都要过归属校验，别人的图拿不到。
   - 会话用 HttpOnly cookie，前端不接触任何 token，也不碰密码存储。
   ───────────────────────────────────────────────────────────────────── */

let account = { user: null, linuxdo: false, images: false };
let cloudCases = [];
/** 续作上下文：非空表示这次生成要接上前一份档案 */
let pendingSeries = null;
/** 账号总览缓存：注销前要用它告诉用户会失去什么 */
let accountOverviewData = null;

/** 配图是否正在推进（串行，同一时间只跑一轮） */
let illustrateBusy = false;
/** 单张重画的并发闸：target -> true */
const redoBusy = new Set();
/**
 * 配图轮次令牌。
 *
 * 为什么需要：配图是逐张串行的，一轮可能跑好几分钟。
 * 这期间用户可能注册、切视图、或者又点了一次生成 —— 页面一重渲染，
 * 旧那一轮的 DOM 引用就失效了，但它还在跑，还占着 illustrateBusy，
 * 新一轮直接被挡回去，结果一张图都没有（实测踩到）。
 * 每次取消就把令牌 +1，旧循环在下一个 await 后自行退出。
 */
let illustrateToken = 0;

function cancelIllustration() {
  illustrateToken += 1;
  illustrateBusy = false;
  setCoverIllustrating(false);
}
/** 配图是否正在推进（串行，同一时间只跑一轮） */

function isLoggedIn() {
  return Boolean(account.user);
}

/** 统一的接口调用：自动带 cookie，统一解析 JSON 与错误 */
async function api(path, { method = "GET", body = null } = {}) {
  const init = { method, headers: { Accept: "application/json" }, credentials: "same-origin" };
  if (body !== null) {
    init.headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(body);
  }
  const response = await fetch(path, init);
  const contentType = response.headers.get("content-type") || "";
  const data = contentType.includes("application/json") ? await response.json().catch(() => null) : null;
  return { status: response.status, ok: response.ok, data };
}

async function loadAccount() {
  try {
    const [me, cfg] = await Promise.all([api("/api/auth/me"), api("/api/auth/config")]);
    account.user = me.data?.user || null;
    account.linuxdo = Boolean(cfg.data?.linuxdo);
    account.images = Boolean(cfg.data?.images);
  } catch {
    account = { user: null, linuxdo: false, images: false };
  }
  reflectAccount();
  // 首屏渲染时还没拿到 /api/auth/config，配图区会先按"未启用"画。
  // 配置回来后重绘那一块，否则要等下一次生成才纠正过来。
  if (!inflight && !illustrateBusy) refreshArtBlock();
  return account;
}

/** 只重绘配图区，不动表单和其它内容 */
function refreshArtBlock() {
  const host = document.querySelector("#case-art");
  if (!host || !currentRecord) return;
  host.innerHTML = artMarkup(currentRecord);
}

/** 侧栏与导航的账号态 */
function reflectAccount() {
  const name = document.querySelector("#profile-name");
  const note = document.querySelector("#profile-note");
  const avatar = document.querySelector("#profile-avatar");
  const navLabel = document.querySelector("#nav-account-label");
  const user = account.user;

  if (name) name.textContent = user ? user.displayName || user.username : "未登录";
  if (note) note.textContent = user ? "云端档案 · 按账号隔离" : "本地档案模式";
  if (avatar) {
    const text = user ? String(user.displayName || user.username).slice(0, 1) : "?";
    avatar.textContent = text.toUpperCase();
    avatar.classList.toggle("is-user", Boolean(user));
  }
  if (navLabel) navLabel.textContent = user ? "我的账号" : "登录 / 注册";

  // 右上角那颗：原来写死"管理者"还跳到系统设置，跟账号无关（用户反馈懵）
  const topLabel = document.querySelector("#top-account-label");
  const topAvatar = document.querySelector("#top-avatar");
  if (topLabel) topLabel.textContent = user ? user.displayName || user.username : "登录 / 注册";
  if (topAvatar) {
    const text = user ? String(user.displayName || user.username).slice(0, 1).toUpperCase() : "";
    if (text) {
      topAvatar.textContent = text;
      topAvatar.dataset.letter = "true";
    } else {
      // 未登录时恢复成默认的人形图标
      topAvatar.textContent = "";
      delete topAvatar.dataset.letter;
      if (!topAvatar.querySelector("svg")) {
        topAvatar.innerHTML = '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.2"/><path d="M5.5 20c.7-3.7 2.9-5.6 6.5-5.6s5.8 1.9 6.5 5.6"/></svg>';
      }
    }
  }
}

/** 登录/注册成功后统一收尾 */
async function afterAuthSuccess(message) {
  await loadAccount();
  // 登录前存在本地的副本不动：它们是"这台设备上的"，不上传也不删除
  if (isLoggedIn()) await syncCloudCases();
  showToast(message);
  renderView("workbench");
  reflectAccount();
}

async function syncCloudCases() {
  // 游客也有服务端档案（挂在它的隐藏身份下），所以不再按登录与否清空
  try {
    const res = await api("/api/cases");
    cloudCases = res.data?.cases || [];
  } catch {
    cloudCases = [];
  }
  return cloudCases;
}

/* ─────────────────────────────────────────── 分享 ───────────────────── */

function isGuestAccount() {
  return Boolean(account.user) && String(account.user.username || "").startsWith("guest_");
}

function showShareBar(url) {
  const bar = document.querySelector("#share-bar");
  const input = document.querySelector("#share-link");
  if (!bar || !input) return;
  input.value = url;
  bar.hidden = false;
  input.focus();
  input.select();
}

/**
 * 生成分享链接。
 *
 * 不做"静默复制"：无痕/未授权环境下 clipboard 会失败，
 * 所以把链接显示在只读输入框里，用户自己复制也成。
 */
async function shareCurrentCase() {
  if (!isLoggedIn()) {
    showToast("分享需要登录账号。");
    renderView("account");
    return;
  }
  if (isGuestAccount()) {
    showToast("当前是游客身份，登录后才能真正分享。");
    renderView("account");
    return;
  }
  if (!currentCaseKey) {
    const key = await persistCase(currentRecord);
    if (!key) {
      showToast("保存副本失败，无法分享。");
      return;
    }
  }
  try {
    const days = Number(document.querySelector("#share-days")?.value ?? 30);
    const res = await api(`/api/cases/${encodeURIComponent(currentCaseKey)}/share`, { method: "POST", body: { days } });
    if (!res.data?.ok) {
      showToast(res.data?.message || "分享失败。");
      return;
    }
    const url = `${location.origin}${res.data.path}`;
    // 已有链接会被沿用，未必是这次选的天数——如实告诉用户
    const exp = res.data.expiresAt ? new Date(res.data.expiresAt) : null;
    const expText = exp
      ? `${exp.getFullYear()}-${String(exp.getMonth() + 1).padStart(2, "0")}-${String(exp.getDate()).padStart(2, "0")} 到期`
      : "永久有效";
    if (res.data.reused) showToast(`这个副本已有分享链接，沿用原链接（${expText}）。`);
    showShareBar(url);
    try {
      await navigator.clipboard.writeText(url);
      showToast("分享链接已复制。");
    } catch {
      showToast("分享链接已生成，请手动复制。");
    }
  } catch {
    showToast("网络异常，分享失败。");
  }
}

async function copyShareLink() {
  const input = document.querySelector("#share-link");
  if (!input || !input.value) return;
  input.select();
  try {
    await navigator.clipboard.writeText(input.value);
    showToast("已复制。");
  } catch {
    showToast("请手动复制（已选中）。");
  }
}

async function revokeShare() {
  if (!currentCaseKey) return;
  if (!window.confirm("取消分享后，这个链接会立刻失效。确定吗？")) return;
  try {
    const res = await api(`/api/cases/${encodeURIComponent(currentCaseKey)}/share`, { method: "DELETE" });
    const bar = document.querySelector("#share-bar");
    if (bar) bar.hidden = true;
    showToast(res.data?.ok ? "已取消分享。" : "取消失败，请重试。");
  } catch {
    showToast("网络异常，取消失败。");
  }
}

/* ─────────────────────────────────────────── 只读分享页 ─────────────── */

/**
 * ?share=<token> 时渲染只读页。
 *
 * 返回 true 表示已经接管页面，启动流程就不再进工作台。
 * 故意不做任何写操作：没有收藏、没有配图、没有分享按钮。
 */
async function maybeRenderShareView() {
  const token = new URLSearchParams(location.search).get("share");
  if (!token) return false;

  document.body.dataset.shareMode = "true";
  root.innerHTML = `<div class="share-loading">正在打开共享档案…</div>`;

  try {
    const res = await api(`/api/shared/${encodeURIComponent(token)}`);
    if (!res.data?.ok) {
      root.innerHTML = `<div class="share-empty"><h1>链接不可用</h1><p>${esc(
        res.data?.message || "这份分享不存在，或者创建者已经撤销了它。"
      )}</p><a class="button-primary" href="/">去生成一份自己的副本</a></div>`;
      return true;
    }
    // 记住 token：分享页也能试玩，对局要记到这份副本上
    sharedToken = token;
    sharePopularity = res.data.popularity || null;
    currentRecord = res.data.record;
    currentCaseKey = null;
    root.innerHTML = previewMarkup(res.data.record, {
      share: true,
      art: res.data.art || [],
      ownerName: res.data.ownerName,
      popularity: res.data.popularity || null,
    });
    // 分享页没有走 bindWorkbench，试玩按钮要单独接上
    root.querySelectorAll('[data-action="play"]').forEach((button) =>
      button.addEventListener("click", () => {
        startPlay();
      })
    );
    const crumb = document.querySelector("#crumb-current");
    if (crumb) crumb.textContent = "共享副本";
    document.title = `${res.data.record.title} · 歧路档案`;

    /**
     * 分享页要能被预览、被搜索到：动态改 og/title/description。
     * 爬虫不跑 JS，所以服务端 /s/ 也有兜底（见 server 的 share 页处理）。
     */
    const setMeta = (selector, attr, value) => {
      let el = document.head.querySelector(selector);
      if (!el) {
        el = document.createElement("meta");
        if (selector.includes("property=")) el.setAttribute("property", selector.split('"')[1]);
        else el.setAttribute("name", selector.split('"')[1]);
        document.head.appendChild(el);
      }
      el.setAttribute(attr, value);
    };
    const intro = String(res.data.record.intro || "").slice(0, 110);
    setMeta('meta[property="og:title"]', "content", `${res.data.record.title} · 歧路档案`);
    setMeta('meta[property="og:description"]', "content", intro);
    setMeta('meta[name="description"]', "content", intro);
    const scene = (res.data.art || []).find((item) => item.target === "scene");
    if (scene?.url) setMeta('meta[property="og:image"]', "content", `${location.origin}${scene.url}`);
  } catch {
    root.innerHTML = `<div class="share-empty"><h1>加载失败</h1><p>网络异常，请刷新重试。</p><a class="button-primary" href="/">回到首页</a></div>`;
  }
  return true;
}

/* ─────────────────────────────────────────── 编辑已生成副本 ─────────── */

/**
 * 编辑抽屉。
 *
 * 只开放文字类字段：地点/维度/主题这些会改编号和封面的参数故意不给改，
 * 想换就重新生成一份（服务端也按白名单忽略）。
 */
function editSheetMarkup(record) {
  const input = (id, label, value) =>
    `<label class="edit-field"><span>${label}</span><input class="control" id="edit-${id}" value="${esc(value)}" /></label>`;
  const area = (id, label, value, rows) =>
    `<label class="edit-field"><span>${label}</span><textarea class="control edit-area" id="edit-${id}" rows="${rows}">${esc(value)}</textarea></label>`;

  return `<section class="edit-sheet" id="edit-sheet" aria-label="编辑副本">
    <header class="edit-sheet-head">
      <strong>编辑副本</strong>
      <span>保存后会重新跑一遍校验，不合格会被拦下</span>
    </header>
    ${input("title", "标题", record.title)}
    ${area("intro", "简介", record.intro, 4)}
    ${input("task", "任务目标", record.task)}
    ${area("mechanism", "运行机制", record.mechanism, 4)}
    ${area("truth", "隐藏真相", record.truth, 4)}
    ${area("rules", "入场规则（一行一条）", (record.rules || []).join("\n"), 6)}
    ${input("reward", "副本遗产", record.reward)}
    ${input("cost", "副本代价", record.cost)}
    <p class="edit-error" id="edit-error" role="alert" hidden></p>
    <div class="edit-actions">
      <button class="button-primary" type="button" data-action="save-edit">保存修改</button>
      <button class="plain-button" type="button" data-action="cancel-edit">取消</button>
    </div>
  </section>`;
}

function openEditSheet() {
  const panel = document.querySelector("#case-preview");
  if (!panel) return;
  if (document.querySelector("#edit-sheet")) return;

  // 插在工具栏后面（面板顶部），而不是追加到最底部 ——
  // 预览面板是吸顶可滚动的，放底部要滚很久才看得到（实测）。
  const anchor = panel.querySelector(".preview-toolbar") || panel.firstElementChild;
  if (anchor) anchor.insertAdjacentHTML("afterend", editSheetMarkup(currentRecord));
  else panel.insertAdjacentHTML("afterbegin", editSheetMarkup(currentRecord));

  const sheet = document.querySelector("#edit-sheet");

  // 抽屉是点开后才插进 DOM 的，bindWorkbench 早就跑过了，
  // 所以这里必须自己绑一次，否则按钮点了没反应（实测踩到）。
  sheet?.querySelector('[data-action="save-edit"]')?.addEventListener("click", saveEdit);
  sheet?.querySelector('[data-action="cancel-edit"]')?.addEventListener("click", closeEditSheet);

  panel.scrollTop = 0;
  sheet?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  document.querySelector("#edit-title")?.focus();
}

function closeEditSheet() {
  document.querySelector("#edit-sheet")?.remove();
  // 抽屉关掉后焦点回到「编辑」按钮，不然键盘用户会掉回 body
  document.querySelector('[data-action="edit"]')?.focus();
}

async function saveEdit() {
  const sheet = document.querySelector("#edit-sheet");
  if (!sheet || !currentCaseKey) {
    showToast("这份副本还没存到账号里，没法编辑。");
    return;
  }
  const value = (id) => document.querySelector(`#edit-${id}`)?.value ?? "";
  const patch = {
    title: value("title").trim(),
    intro: value("intro").trim(),
    task: value("task").trim(),
    mechanism: value("mechanism").trim(),
    truth: value("truth").trim(),
    reward: value("reward").trim(),
    cost: value("cost").trim(),
    rules: value("rules")
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean),
  };

  const button = sheet.querySelector('[data-action="save-edit"]');
  const error = document.querySelector("#edit-error");
  if (error) error.hidden = true;
  if (button) {
    button.disabled = true;
    button.textContent = "保存中…";
  }

  try {
    const res = await api(`/api/cases/${encodeURIComponent(currentCaseKey)}`, { method: "PATCH", body: patch });
    if (!res.data?.ok) {
      if (error) {
        error.textContent = res.data?.message || "保存失败";
        error.hidden = false;
      }
      return;
    }
    currentRecord = res.data.record;
    closeEditSheet();
    updatePreview(currentRecord);
    syncCloudCases().catch(() => {});
    try {
      const [auditor, engine] = await Promise.all([
        ensureCaseAuditor(),
        playEngine ? Promise.resolve(playEngine) : import("/play-engine.mjs").then((m) => (playEngine = m)),
      ]);
      const report = auditor.auditCaseRecord(currentRecord, engine);
      showToast(
        report.issues.length
          ? `已保存修改（质量 ${report.score} 分 · 提醒：${report.issues[0]}）`
          : `已保存修改 · 联动检查通过（质量 ${report.grade} / ${report.score} 分）。`
      );
    } catch {
      showToast("已保存修改。");
    }
  } catch {
    if (error) {
      error.textContent = "网络异常，未保存";
      error.hidden = false;
    }
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = "保存修改";
    }
  }
}

/* ─────────────────────────────────────────── 每日副本 ───────────────── */

/** 北京时间的日期键，与后端口径一致（YYYY-MM-DD） */
function dailyDayKey() {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai" }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

/** 按日期确定地选一份副本：同一天所有人看到的是同一个 */
function dailyRecord() {
  const key = dailyDayKey();
  let hash = 0;
  for (const ch of key) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
  return records[Math.abs(hash) % records.length];
}

let dailyStatsCache = null;
/** 上次渲染每日战况时用的日期：跨零点要自动刷新，否则停在前一天的数据上 */
let dailyRenderedDay = null;
let dailyDayTimer = null;

function dailyBannerMarkup() {
  const record = dailyRecord();
  const stats = dailyStatsCache;
  const meta = stats
    ? `全站 ${stats.players} 人挑战 · 通关率 ${stats.clearRate}%${stats.bestRate ? ` · 最好结局 ${stats.bestRate}%` : ""}`
    : "今天还没人通关，你可以是第一个";
  return `<section class="daily-banner" id="daily-banner" aria-label="今日副本">
    <div class="daily-copy">
      <p class="daily-kicker">DAILY · ${esc(dailyDayKey())}</p>
      <h3>${esc(record.title)}</h3>
      <p class="daily-meta">${esc(meta)}</p>
    </div>
    <button class="button-primary daily-button" type="button" data-action="daily-play">挑战今日副本</button>
  </section>`;
}

async function loadDailyStats() {
  try {
    // 记下这次用的日期：跨零点后要能对比出"已经换天了"
    dailyRenderedDay = dailyDayKey();
    const res = await api(`/api/plays?day=${encodeURIComponent(dailyRenderedDay)}`);
    dailyStatsCache = res.data?.daily || null;
  } catch {
    dailyStatsCache = null;
  }
  scheduleDailyRollover();
  const banner = document.querySelector("#daily-banner");
  if (banner) {
    banner.outerHTML = dailyBannerMarkup();
    const btn = document.querySelector('[data-action="daily-play"]');
    if (btn) btn.addEventListener("click", startDailyPlay);
  }
}

/**
 * 跨零点自动换天。
 *
 * 页面可能一直开着（挂机、放后台），过了北京零点还停在前一天的战况上。
 * 每分钟对一次日期：变了就重拉今日数据并重绘横幅。
 * 用轮询而不是 setTimeout 到零点，是因为休眠/唤醒会让长定时器不可靠。
 */
function scheduleDailyRollover() {
  if (dailyDayTimer) return;
  dailyDayTimer = window.setInterval(() => {
    if (document.body.dataset.currentView !== "workbench") return;
    if (!dailyRenderedDay) return;
    if (dailyDayKey() === dailyRenderedDay) return;
    dailyRenderedDay = dailyDayKey();
    dailyStatsCache = null;
    if (document.querySelector("#daily-banner")) {
      const banner = document.querySelector("#daily-banner");
      if (banner) banner.outerHTML = dailyBannerMarkup();
      const btn = document.querySelector('[data-action="daily-play"]');
      if (btn) btn.addEventListener("click", startDailyPlay);
    }
    loadDailyStats();
  }, 60000);
}

async function startDailyPlay() {
  challengeDay = dailyDayKey();
  currentCaseKey = null;
  sharedToken = null;
  currentRecord = dailyRecord();
  updatePreview(currentRecord);
  await startPlay();
}

/** 键位切换时清掉每日上下文 */
function clearsDailyContext() {
  challengeDay = null;
}

/**
 * 弹层的通用键盘行为：Esc 关闭、Tab 在弹层内循环。
 *
 * 只对 role=dialog 生效。不这么做的话，键盘用户 Tab 会跑到背后的页面上，
 * 视觉上却还停在弹层里，完全迷失。
 */
function trapDialogKeys(event, container, onClose) {
  if (!container) return;
  if (event.key === "Escape") {
    event.preventDefault();
    onClose();
    return;
  }
  if (event.key !== "Tab") return;

  const focusables = Array.from(
    container.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')
  ).filter((el) => el.offsetParent !== null || el === document.activeElement);
  if (!focusables.length) return;

  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  const active = document.activeElement;

  if (event.shiftKey && (active === first || !container.contains(active))) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (active === last || !container.contains(active))) {
    event.preventDefault();
    first.focus();
  }
}

document.addEventListener("keydown", (event) => {
  const welcome = document.querySelector("#welcome-mask");
  if (welcome) {
    trapDialogKeys(event, welcome, closeWelcome);
    return;
  }
  const sheet = document.querySelector("#edit-sheet");
  if (sheet && !document.querySelector("#welcome-mask")) {
    trapDialogKeys(event, sheet, closeEditSheet);
  }
});

/* ─────────────────────────────────────────── 离线检测 ───────────────── */

/**
 * 断网时不要让人白等。
 *
 * 生成一次 1-3 分钟，如果中途网络断了，现在的行为是等超时才报错。
 * 这里监听 online/offline：断网时立刻提示，恢复后自动重连（重试一次）。
 */
let offlineBanner = null;
let wasOffline = false;

function showOfflineBanner(reason = "网络已断开，正在等待恢复…") {
  if (offlineBanner) {
    offlineBanner.textContent = reason;
    return;
  }
  offlineBanner = document.createElement("div");
  offlineBanner.className = "offline-banner";
  offlineBanner.setAttribute("role", "status");
  offlineBanner.setAttribute("aria-live", "polite");
  offlineBanner.textContent = reason;
  document.body.appendChild(offlineBanner);
}

function hideOfflineBanner() {
  offlineBanner?.remove();
  offlineBanner = null;
}

function bindNetworkStatus() {
  window.addEventListener("offline", () => {
    wasOffline = true;
    showOfflineBanner();
  });

  window.addEventListener("online", () => {
    hideOfflineBanner();
    // 只有真的断过才提示"恢复"，避免页面加载时的误报
    if (wasOffline) {
      wasOffline = false;
      showToast("网络已恢复。");
    }
  });

  // 某些浏览器不触发 online 事件（比如从休眠唤醒），定时兜底检查
  window.setInterval(() => {
    if (!navigator.onLine) {
      if (!offlineBanner) showOfflineBanner();
    } else if (offlineBanner) {
      hideOfflineBanner();
    }
  }, 15000);
}


/**
 * 续写系列：把当前副本的少量特征记下来，写入生成表单。
 *
 * 不是"再生成一份一模一样的"——而是把地名、实体、悬念带过去，让模型
 * 在同一个世界里写新的一份。所以这里只取特征，不复制整份记录。
 */
function startSeries() {
  const record = currentRecord;
  if (!record) return;
  const entities = (record.entities || []).map((e) => e.name).filter(Boolean).slice(0, 3);

  pendingSeries = {
    // 父副本 key：服务端据此把续作挂到系列树上（会校验归属）
    parentKey: currentCaseKey || null,
    title: record.title || "",
    place: record.place || "",
    entities,
    // 悬念取「隐藏真相」的开头：它通常是"为什么会这样"，续作接这个最自然
    hook: String(record.truth || "").slice(0, 60),
  };

  renderView("workbench");
  const banner = document.querySelector("#series-banner");
  if (banner) {
    banner.hidden = false;
    banner.innerHTML =
      `<span class="series-label">接续</span>` +
      `<strong>${esc(record.title)}</strong>` +
      `<span class="series-meta">${esc(record.place || "")}${entities.length ? ` · ${entities.map((n) => esc(n)).join(" / ")}` : ""}</span>` +
      `<button class="series-clear" type="button" data-action="series-clear">取消</button>`;
    // 横幅内容是刚注入的，直接绑在容器上，别指望 renderView 之后再挂
    banner.onclick = (event) => {
      if (event.target.closest('[data-action="series-clear"]')) clearSeries();
    };
  }
  showToast("已接上前一份档案，生成时会延续它的世界观。");
}

/** 清掉续作上下文，回到普通生成 */
function clearSeries() {
  pendingSeries = null;
  const banner = document.querySelector("#series-banner");
  if (banner) {
    banner.hidden = true;
    banner.innerHTML = "";
  }
}
/* ─────────────────────────────────────────── 移动端输入态 ───────────── */

/**
 * 软键盘弹起时给 body 打标记。
 *
 * 手机上主按钮是吸底的（sticky bottom:0），键盘一弹起来它会浮到键盘上方，
 * 正好压住正在输入的那个框。用 visualViewport 的高度差判断键盘是否打开。
 */
function bindKeyboardState() {
  const vv = window.visualViewport;
  if (!vv) return;
  let baseHeight = vv.height;

  const update = () => {
    // 键盘打开时可视高度会明显小于"正常"高度
    const shrunk = vv.height < baseHeight - 120;
    document.body.dataset.keyboard = shrunk ? "open" : "closed";
  };

  vv.addEventListener("resize", () => {
    // 只在明显变小后才更新基准，避免键盘收起时基准被改小
    if (vv.height > baseHeight) baseHeight = vv.height;
    update();
  });
  vv.addEventListener("scroll", update);
  update();
}

/* ─────────────────────────────────────────── 首次访问引导 ───────────── */

function welcomedBefore() {
  try {
    return localStorage.getItem(WELCOME_KEY) === "1";
  } catch {
    // 隐私模式下读不到，就当作看过了，别一直弹
    return true;
  }
}

function markWelcomed() {
  try {
    localStorage.setItem(WELCOME_KEY, "1");
  } catch {
    /* ignore */
  }
}

function welcomeMarkup() {
  return `<div class="welcome-mask" id="welcome-mask" role="dialog" aria-modal="true" aria-labelledby="welcome-title">
    <section class="welcome-card">
      <p class="welcome-kicker">THE DREAD ARCHIVE</p>
      <h2 id="welcome-title">这站不只是"生成一段文字"</h2>
      <ul class="welcome-list">
        <li><span class="welcome-num">01</span><div><strong>生成副本档案</strong><p>选择恐怖怪谈、都市高武或修仙玄幻，生成可验证的机制、角色、抉择与多结局。</p></div></li>
        <li><span class="welcome-num">02</span><div><strong>配图与试玩</strong><p>为场景和角色配图，再亲手推进副本；资源与行动会改变结局，选择序列可稳定回放。</p></div></li>
        <li><span class="welcome-num">03</span><div><strong>记录与每日副本</strong><p>每局都会记下来，可回放、可收集结局；每天还有一份全站共玩的挑战。</p></div></li>
      </ul>
      <div class="welcome-actions">
        <button class="button-primary" type="button" data-welcome="start">先随便看看</button>
        <button class="plain-button" type="button" data-welcome="daily">直接挑战今日副本</button>
      </div>
      <p class="welcome-foot">不需要注册也能生成和试玩。</p>
    </section>
  </div>`;
}

function openWelcome() {
  if (welcomedBefore()) return;
  if (document.querySelector("#welcome-mask")) return;
  document.body.insertAdjacentHTML("beforeend", welcomeMarkup());
  const mask = document.querySelector("#welcome-mask");
  // 焦点送进弹层：键盘用户不该还停在背后的页面上
  mask?.querySelector("[data-welcome]")?.focus();
  mask?.addEventListener("click", (event) => {
    const action = event.target.closest("[data-welcome]")?.dataset.welcome;
    if (!action) {
      // 点击遮罩空白也算"看过了"，但别误伤卡片内部
      if (event.target === mask) closeWelcome();
      return;
    }
    if (action === "daily") {
      closeWelcome();
      startDailyPlay();
      return;
    }
    closeWelcome();
  });
}

function closeWelcome() {
  markWelcomed();
  document.querySelector("#welcome-mask")?.remove();
  // 焦点回到导航，别让它掉到 body 上
  document.querySelector('.nav-item[data-nav="workbench"]')?.focus();
}

/* ─────────────────────────────────────────── 试玩（有状态解谜）──────── */

let playEngine = null;
let playRun = null;
/** 当前副本的战绩（同一份副本、同一个人） */
let playStats = null;
/** 当前副本的最近对局，用于回放 */
let playHistory = [];
/** 当前试玩副本已落盘的配图映射（target -> url） */
let playArtMap = {};

async function loadPlayArt(caseKey) {
  playArtMap = {};
  if (!caseKey) return;
  try {
    const res = await api(`/api/cases/${encodeURIComponent(caseKey)}/images`);
    if (currentCaseKey !== caseKey) return;
    const map = {};
    for (const item of res.data?.images || []) {
      if (item.status === "ready") map[item.target] = `/media/${caseKey}/${item.target}`;
    }
    playArtMap = map;
    if (root.dataset.currentView === "play") renderPlay();
  } catch {
    /* 拿不到配图不影响纯文字试玩 */
  }
}
/** 回放状态：{ playsItem, choices, step } */
let replayState = null;
/** 分享页打开时的 token：让陌生人玩的那局也能记到这份副本上 */
let sharedToken = null;
/** 分享页拿到的全局热度 */
let sharePopularity = null;
/** 本人在本副本解锁过的结局标题 */
let unlockedTitles = [];
/** 每日副本上下文：非空表示当前这局算在"这一天"的挑战里 */
let challengeDay = null;
/** 当前口径下的个人最佳一局 */
let playBest = null;

const PLAY_KIND_LABEL = { best: "最好结局", normal: "勉强离开", bad: "空手而归", lost: "理智归零" };

function playResourceLabels(record) {
  if (record?.genre === "urban_martial") return { sanity: "战意", clue: "情报", rule: "战术" };
  if (record?.genre === "cultivation") return { sanity: "心神", clue: "悟机", rule: "法则" };
  return { sanity: "理智", clue: "线索", rule: "规矩" };
}

function playKindLabel(kind, record) {
  if (kind === "lost") return `${playResourceLabels(record).sanity}耗尽`;
  return PLAY_KIND_LABEL[kind] || kind || "结算";
}

/**
 * 结局收集。
 *
 * 只显示"见到过没有"，没见到的用问号遮住标题但保留达成条件——
 * 给个"下次怎么能拿到"的线索，比全遮住更想再来一局。
 */
function endingCollectionMarkup() {
  const endings = Array.isArray(currentRecord?.endings) ? currentRecord.endings : [];
  if (!endings.length) return "";
  const seen = new Set(unlockedTitles);
  const got = endings.filter((item) => seen.has(item.title)).length;
  const rows = endings
    .map((item) => {
      const unlocked = seen.has(item.title);
      return `<li class="ending-cell" data-unlocked="${unlocked ? "yes" : "no"}">
        <span class="ending-cell-title">${unlocked ? esc(item.title || "未命名结局") : "待试玩解锁"}</span>
        <span class="ending-cell-cond">${esc(item.condition || "达成条件未记录")}</span>
      </li>`;
    })
    .join("");
  return `<div class="play-collection">
    <p class="play-collection-title">结局收集 <strong>${got}</strong> / ${endings.length}</p>
    <ul class="ending-grid">${rows}</ul>
  </div>`;
}

/**
 * 内容自检警告：只提示，不阻断。
 *
 * 文本相似度天然有误差，误杀一份好副本比放过一份散的更伤。
 * 显示在预览面板顶部，让人自己判断要不要重生成。
 */
function showContentWarnings(warnings) {
  const box = document.querySelector("#content-warnings");
  if (!box) return;
  const list = Array.isArray(warnings) ? warnings.filter((w) => w?.message) : [];
  if (!list.length) {
    box.hidden = true;
    box.innerHTML = "";
    return;
  }
  box.hidden = false;
  box.innerHTML =
    `<span class="warn-label">自检提示</span>` +
    list.map((w) => `<p>${esc(w.message)}</p>`).join("");
}

/**
 * 系列时间线：显示这条副本所在的整条链。
 *
 * 只在有 parentKey 或确实查到多条时才显示——孤副本不该出现一个空的系列块。
 */
async function loadSeriesChain() {
  const box = document.querySelector("#series-chain");
  if (!box) return;
  if (!currentCaseKey || !isLoggedIn()) {
    box.hidden = true;
    return;
  }
  try {
    const res = await api(`/api/cases/${encodeURIComponent(currentCaseKey)}/series`);
    const chain = res.data?.series || [];
    if (chain.length < 2) {
      box.hidden = true;
      box.innerHTML = "";
      return;
    }
    const index = chain.findIndex((item) => item.caseKey === currentCaseKey);
    box.hidden = false;
    box.innerHTML =
      `<div class="series-chain-head"><span>系列 · 共 ${chain.length} 部</span><small>当前第 ${index + 1} 部</small></div>` +
      `<ol class="series-chain-list">` +
      chain
        .map((item, i) => {
          const current = item.caseKey === currentCaseKey;
          return `<li class="${current ? "is-current" : ""}"><span class="series-order">${String(i + 1).padStart(2, "0")}</span><span class="series-title">${esc(item.title)}</span><small>${esc(item.place || "")}</small></li>`;
        })
        .join("") +
      `</ol>`;
  } catch {
    box.hidden = true;
  }
}
/** 个人最佳那一行 */
function bestLineText() {
  if (!playBest) return "";
  const resources = playResourceLabels(currentRecord);
  const kind = playKindLabel(playBest.endingKind, currentRecord);
  const title = playBest.endingTitle || kind;
  return `个人最佳：${title}（${kind}）· ${resources.clue} ${playBest.clue} · ${playBest.turns} 步`;
}

/**
 * 试玩时的目标文案。
 *
 * 不能直接套"个人最佳"——`bestPlayForCase` 只是按战绩排序选出的一条记录，
 * 当账号只有一次失败时，那条就是"最佳"，可写着"个人最佳"只会让人以为这是个好成绩。
 * 失败的那局如实说，把"越过它"当成目标。
 */
function playTargetText() {
  if (!playBest) return "";
  const resources = playResourceLabels(currentRecord);
  if (playBest.endingKind === "lost") {
    const title = playBest.endingTitle || `${resources.sanity}耗尽`;
    return `你上一次只走到「${title}」（${resources.clue} ${playBest.clue} · ${playBest.turns} 步），这次试着越过它。`;
  }
  return bestLineText();
}

/**
 * 副本预览里的常驻结局图鉴。
 *
 * 结算屏的收集面板只能看一次；想让人"回去补齐"，得能在副本上随时看到进度。
 */
async function loadCaseCollection() {
  const box = document.querySelector("#case-collection");
  if (!box) return;
  if (!currentCaseKey) {
    box.hidden = true;
    box.innerHTML = "";
    return;
  }
  try {
    const res = await api(`/api/plays?caseKey=${encodeURIComponent(currentCaseKey)}`);
    unlockedTitles = res.data?.unlocked || [];
    playBest = res.data?.best || null;
    const endings = Array.isArray(currentRecord?.endings) ? currentRecord.endings : [];
    if (!endings.length) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    box.innerHTML =
      `<div class="preview-collection-head"><span>结局图鉴</span><small>${unlockedTitles.length} / ${endings.length}${unlockedTitles.length ? "" : " · 点试玩解锁"}</small></div>` +
      endingCollectionMarkup() +
      (bestLineText() ? `<p class="preview-best">${esc(bestLineText())}</p>` : "");
  } catch {
    box.hidden = true;
  }
}

function playRecordText() {
  const resources = playResourceLabels(currentRecord);
  if (!playStats || !playStats.total) {
    // 每日副本没有"本副本战绩"，直接给全站口径
    if (challengeDay && dailyStatsCache) {
      return `今日全站 ${dailyStatsCache.players} 人挑战 · 通关率 ${dailyStatsCache.clearRate}% · 平均${resources.clue} ${dailyStatsCache.avgClue}`;
    }
    return "这会是这份副本的第一局记录。";
  }
  const { total, clearRate, avgClue, byKind } = playStats;
  const totalEndings = Array.isArray(currentRecord?.endings) ? currentRecord.endings.length : 0;
  const collected = totalEndings ? ` · 结局 ${Math.min(unlockedTitles.length, totalEndings)}/${totalEndings}` : "";
  // 每日副本用"全站 N 人"口径，普通副本用"全站 N 次"
  const hot = challengeDay
    ? dailyStatsCache
      ? ` · 今日全站 ${dailyStatsCache.players} 人 / 通关率 ${dailyStatsCache.clearRate}%`
      : ""
    : sharePopularity?.plays
      ? ` · 全站 ${sharePopularity.plays} 次 / 通关率 ${sharePopularity.clearRate}%`
      : "";
  if (!playStats) return `本副本已记录 ${playHistory.length} 局${hot}`;
  return `本副本已记录 ${total} 局 · 通关率 ${clearRate}% · 平均${resources.clue} ${avgClue}（最好 ${byKind.best} 次 / 失败 ${byKind.lost} 次）${collected}${hot}`;
}

function playHistoryMarkup() {
  if (!playHistory.length) return "";
  const resources = playResourceLabels(currentRecord);
  const rows = playHistory.slice(0, 5).map((item) => {
    const when = String(item.createdAt || "").replace("T", " ").slice(5, 16);
    return `<li class="play-history-item">
      <span class="play-history-kind" data-kind="${esc(item.endingKind)}">${esc(playKindLabel(item.endingKind, currentRecord))}</span>
      <span class="play-history-meta">${esc(when)} · ${item.turns} 步 · ${resources.clue} ${item.clue}</span>
      <button class="small-link" type="button" data-replay-id="${esc(item.id)}">回放</button>
    </li>`;
  });
  return `<div class="play-history"><p class="play-history-title">最近对局</p><ul>${rows.join("")}</ul></div>`;
}

function paintPlayRecord() {
  const el = document.querySelector("#play-record");
  if (el) el.textContent = playRecordText();
}

/** 战绩和最近对局一起刷新（同一个接口） */
async function loadPlayRecord() {
  // 每日副本：按天拿"我的记录 + 全站战况"
  if (challengeDay) {
    try {
      const res = await api(`/api/plays?day=${encodeURIComponent(challengeDay)}`);
      playStats = null;
      playHistory = res.data?.plays || [];
      unlockedTitles = [];
      dailyStatsCache = res.data?.daily || null;
    } catch {
      playHistory = [];
      dailyStatsCache = null;
    }
    paintPlayRecord();
    const box = document.querySelector("#play-history");
    if (box) box.innerHTML = playHistoryMarkup();
    const collection = document.querySelector("#play-collection");
    if (collection) collection.innerHTML = endingCollectionMarkup();
    return;
  }

  // 分享页没有 caseKey，用 token 让服务端反解出副本
  if (!currentCaseKey && !sharedToken) {
    playStats = null;
    playHistory = [];
    unlockedTitles = [];
    paintPlayRecord();
    return;
  }
  try {
    const query = currentCaseKey
      ? `caseKey=${encodeURIComponent(currentCaseKey)}`
      : `shareToken=${encodeURIComponent(sharedToken)}`;
    const res = await api(`/api/plays?${query}`);
    playStats = res.data?.stats || null;
    playHistory = res.data?.plays || [];
    unlockedTitles = res.data?.unlocked || [];
    playBest = res.data?.best || null;
    if (res.data?.popularity) sharePopularity = res.data.popularity;
  } catch {
    playStats = null;
    playHistory = [];
    unlockedTitles = [];
  }
  paintPlayRecord();
  const box = document.querySelector("#play-history");
  if (box) box.innerHTML = playHistoryMarkup();
  const collection = document.querySelector("#play-collection");
  if (collection) collection.innerHTML = endingCollectionMarkup();

}

/** 一局结束就记下来。失败也算记录 —— 那正是"会失败"的证据。 */
async function savePlayRun(run) {
  if (!run || run.saved || run.status !== "ended") return;
  run.saved = true;
  try {
    await api("/api/plays", {
      method: "POST",
      body: {
        caseKey: currentCaseKey,
        // 分享页上玩的人没有 caseKey，用 token 让服务端把记录挂到这份副本
        shareToken: currentCaseKey ? null : sharedToken,
        // 每日副本：不挂 caseKey，按天聚合
        challengeDay: challengeDay || null,
        recordId: run.record.id,
        title: run.record.title,
        difficulty: run.record.difficulty,
        choices: run.choicesMade,
        turns: run.turn,
        clue: run.clue,
        sanity: run.sanity,
        timeLeft: run.time,
        endingKind: run.endingKind,
        endingTitle: run.ending?.title || null,
      },
    });
    await loadPlayRecord();
    // 战绩/最佳是异步拉回来的，重绘一次让结算屏把它们显示出来
    if (document.body.dataset.currentView === "play" && playRun?.status === "ended") renderPlay();
  } catch {
    /* 记不上也不影响继续玩 */
  }
}

/* ── 回放 ── */

function startReplay(playId) {
  const item = playHistory.find((entry) => entry.id === playId);
  if (!item || !playEngine) {
    showToast("这条记录加载不到了。");
    return;
  }
  replayState = { item, choices: item.choices || [], step: 0 };
  renderReplay();
}

function replayControl(action) {
  if (!replayState) return;
  const total = replayState.choices.length;
  if (action === "prev") replayState.step = Math.max(0, replayState.step - 1);
  else if (action === "next") replayState.step = Math.min(total, replayState.step + 1);
  else if (action === "end") replayState.step = total;
  else if (action === "exit") {
    replayState = null;
    renderPlay();
    return;
  }
  renderReplay();
}

function replayView() {
  const { item, choices, step } = replayState;
  // 用同一个引擎重演到第 step 步：确定性保证回放与当时完全一致
  const run = playEngine.replayToStep(currentRecord, choices, step);
  const enc = playEngine.currentEncounter(run);
  const ended = step >= choices.length || run.status === "ended";
  const recentLog = run.log.slice(-6);
  const total = choices.length;

  return `<div class="play-shell">
    <header class="play-head">
      <div>
        <p class="eyebrow"><span class="eyebrow-rule"></span>REPLAY · ${esc(playKindLabel(item.endingKind, run.record))}</p>
        <h1>${esc(item.title || currentRecord.title || "副本")} · 回放</h1>
        <p class="play-sub">第 ${step} / ${total} 步 · 回放由原选择序列重演，结果与当时一致</p>
      </div>
      <button class="plain-button" type="button" data-replay="exit">${icon("arrow")}退出回放</button>
    </header>

    <section class="play-stats" aria-label="资源">
      ${playStatMarkup(playResourceLabels(run.record).sanity, run.sanity, run.sanityMax, "sanity")}
      ${playStatMarkup("时间", run.time, 0, "time")}
      ${playStatMarkup(playResourceLabels(run.record).clue, run.clue, run.clueMax, "clue")}
    </section>

    ${
      enc && !ended
        ? `<section class="play-scene">
      <p class="play-scene-kind">${enc.kind === "choice" ? "抉择" : enc.kind === "entity" ? "遭遇" : "场景"}</p>
      <h2>${esc(enc.title)}</h2>
      <p class="play-scene-text">${esc(enc.text)}</p>
      ${enc.hint ? `<p class="play-scene-hint">${esc(enc.hint)}</p>` : ""}
    </section>`
        : ""
    }

    ${
      ended
        ? `<section class="play-ending" data-kind="${esc(item.endingKind)}">
      <p class="play-ending-kind">${esc(playKindLabel(item.endingKind, run.record))}</p>
      <h2>${esc(item.endingTitle || "副本结束")}</h2>
      <p class="play-ending-cond">这一局共 ${total} 步 · ${playResourceLabels(run.record).clue} ${item.clue} · 剩余时间 ${item.timeLeft}</p>
    </section>`
        : ""
    }

    <div class="replay-controls">
      <button class="plain-button" type="button" data-replay="prev" ${step === 0 ? "disabled" : ""}>上一步</button>
      <button class="button-primary" type="button" data-replay="next" ${ended ? "disabled" : ""}>下一步</button>
      <button class="plain-button" type="button" data-replay="end" ${ended ? "disabled" : ""}>跳到结算</button>
      <span class="replay-progress">${step} / ${total}</span>
    </div>

    <section class="play-log" aria-label="过程">
      ${recentLog
        .map((line) => `<p class="play-log-line" data-kind="${esc(line.kind)}"><span>$</span>${esc(line.text)}</p>`)
        .join("")}
    </section>
  </div>`;
}

function renderReplay() {
  root.innerHTML = replayView();
  root.dataset.currentView = "replay";
  document.body.dataset.currentView = "replay";
  crumb.textContent = `回放 · ${replayState.item.title || ""}`;
  document.querySelectorAll("[data-nav]").forEach((button) => button.classList.remove("is-active"));
  bindReplay();
}

function bindReplay() {
  root.onclick = (event) => {
    const control = event.target.closest("[data-replay]");
    if (control) {
      replayControl(control.dataset.replay);
      return;
    }
    const replayButton = event.target.closest("[data-replay-id]");
    if (replayButton) startReplay(replayButton.dataset.replayId);
  };
}

/* ── 中途存档：刷新/关页面后能接着玩 ── */

const PLAY_SAVE_PREFIX = "qilu-play-";
const PLAY_SAVE_TTL_MS = 7 * 24 * 3600 * 1000;

function playSaveKey(record) {
  return PLAY_SAVE_PREFIX + (currentCaseKey || record?.id || "local");
}

function savePlaySnapshot(run) {
  try {
    if (!run || run.status !== "playing") {
      localStorage.removeItem(playSaveKey(run?.record));
      return;
    }
    localStorage.setItem(
      playSaveKey(run.record),
      JSON.stringify({ choices: run.choicesMade, savedAt: Date.now() })
    );
  } catch {
    /* 隐私模式下 localStorage 会抛错，玩不受影响 */
  }
}

function loadPlaySnapshot(record) {
  try {
    const raw = localStorage.getItem(playSaveKey(record));
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!Array.isArray(data.choices) || data.choices.length === 0) return null;
    if (Date.now() - (Number(data.savedAt) || 0) > PLAY_SAVE_TTL_MS) {
      localStorage.removeItem(playSaveKey(record));
      return null;
    }
    return data;
  } catch {
    return null;
  }
}

/** V3.0 跨周目世界记忆缓存与当前交涉中的 NPC */
let playWorldMemory = null;
let activeNpcChat = null;

function worldScopeKey(record) {
  return currentCaseKey || record?.id || record?.title || "default";
}

async function fetchWorldMemory(record) {
  try {
    const res = await api(`/api/world-state?scope=${encodeURIComponent(worldScopeKey(record))}`);
    return res?.ok && res.data?.ok ? res.data.state || null : null;
  } catch {
    return null;
  }
}

async function persistWorldMemory(run) {
  if (!run || !playEngine?.extractWorldMemorySnapshot || run.__worldSaved) return;
  run.__worldSaved = true;
  const nextMem = playEngine.extractWorldMemorySnapshot(run, playWorldMemory);
  playWorldMemory = nextMem;
  try {
    await api("/api/world-state", {
      method: "PUT",
      body: { scope: worldScopeKey(run.record), state: nextMem },
    });
  } catch {
    /* 离线或未登录时保留内存态 */
  }
}

/** 懒加载引擎：不进首屏包，点「试玩」才拉 */
async function startPlay() {
  if (!playRun || playRun.record !== currentRecord) {
    try {
      if (!playEngine) playEngine = await import("/play-engine.mjs");
    } catch {
      showToast("试玩模块加载失败，请刷新重试。");
      return;
    }
    activeNpcChat = null;
    playWorldMemory = await fetchWorldMemory(currentRecord);
    // 有中途存档就接着上次的进度（同一份副本、同一个浏览器）
    const snapshot = loadPlaySnapshot(currentRecord);
    if (snapshot) {
      playRun = playEngine.replayToStep(currentRecord, snapshot.choices, snapshot.choices.length);
      if (playRun.status === "ended") playRun = playEngine.createRun(currentRecord, { worldMemory: playWorldMemory });
      else showToast(`接着上次的进度：第 ${playRun.turn + 1} 回合。`);
    } else {
      playRun = playEngine.createRun(currentRecord, { worldMemory: playWorldMemory });
    }
    playStats = null;
    playHistory = [];
    loadPlayRecord();
  }
  loadPlayArt(currentCaseKey);
  cancelIllustration();
  renderPlay();
}

function playStatMarkup(label, value, max, tone) {
  const pct = max > 0 ? Math.max(0, Math.min(100, Math.round((value / max) * 100))) : 0;
  return `<div class="play-stat" data-tone="${tone}">
    <span class="play-stat-label">${label}</span>
    <span class="play-stat-bar"><i style="width:${pct}%"></i></span>
    <strong>${value}${max ? `<small>/${max}</small>` : ""}</strong>
  </div>`;
}

/**
 * 试玩时的键盘快捷键：1/2/3 对应三个选项。
 *
 * 挂一个全局监听、按当前视图判断，比每次重渲染都绑/解绑省事；
 * 输入框里打字时不受影响（下面会排除）。
 */
/**
 * 手机上给"按 1 – 5 可以直接选"是假提示：用户没有物理键盘，照着找也找不到。
 * 用触摸点 + 指针类型判断，触屏设备改成"点下面的选项继续"。
 */
function playHintText(count) {
  const touch =
    typeof navigator !== "undefined" &&
    (navigator.maxTouchPoints > 0 || (window.matchMedia?.("(pointer: coarse)")?.matches ?? false));
  return touch ? "点下面的选项继续" : `按 1 – ${count} 可以直接选`;
}

function handlePlayHotkey(event) {
  if (document.body.dataset.currentView !== "play") return;
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  const tag = (event.target?.tagName || "").toLowerCase();
  if (tag === "input" || tag === "textarea" || event.target?.isContentEditable) return;

  // 有道具时会多出第 4 个选项
  const index = ["1", "2", "3", "4", "5"].indexOf(event.key);
  if (index < 0) return;
  const buttons = document.querySelectorAll("[data-play-choice]");
  if (!buttons[index]) return;
  event.preventDefault();
  buttons[index].click();
}

document.addEventListener("keydown", handlePlayHotkey);

/** 把这一局的战绩整理成一句可以贴到群里的文案 */
function playShareText() {
  const run = playRun;
  if (!run) return "";
  const resources = playResourceLabels(run.record);
  const title = run.record?.title || "副本档案";
  const kind = { best: "最好结局", normal: "勉强离开", bad: "空手而归", lost: `${resources.sanity}耗尽` }[run.endingKind] || "结算";
  const ending = run.ending?.title || kind;
  const link = sharedToken ? `${location.origin}/s/${sharedToken}` : `${location.origin}/`;
  return `我在《${title}》里拿到了「${ending}」（${kind}）—— ${run.turn} 步、${resources.clue} ${run.clue}/${run.clueMax}、${resources.sanity} ${run.sanity}。\n来试试：${link}`;
}

async function sharePlayResult() {
  const text = playShareText();
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    showToast("战绩已复制，去贴给朋友吧。");
  } catch {
    showToast("复制失败，可以手动选中文字。");
  }
}

function playView() {
  const run = playRun;
  const enc = playEngine.currentEncounter(run);
  const options = playEngine.choicesFor(run);
  const recent = run.log.slice(-6);

  const endingBlock =
    run.status === "ended"
      ? `<section class="play-ending" data-kind="${esc(run.endingKind || "normal")}">
      <p class="play-ending-kind">${run.endingKind === "lost" ? `失败 · ${esc(playKindLabel(run.endingKind, run.record))}` : run.endingKind === "best" ? `成功 · ${esc(playKindLabel(run.endingKind, run.record))}` : esc(playKindLabel(run.endingKind, run.record))}</p>
      <h2>${esc(run.ending?.title || "副本结束")}</h2>
      ${run.ending?.condition ? `<p class="play-ending-cond">达成条件：${esc(run.ending.condition)}</p>` : ""}
      ${run.ending?.text ? `<p class="play-ending-text">${esc(run.ending.text)}</p>` : ""}
      ${run.sideEffect ? `<p class="play-side-effect" data-level="${esc(run.sideEffect.level)}"><span>${icon("seed")}代价</span>${esc(run.sideEffect.text)}</p>` : ""}
      ${run.record.truth ? `<div class="play-truth"><strong>${run.record.genre && run.record.genre !== "horror" ? "事件真相" : "隐藏真相"}</strong><p>${esc(run.record.truth)}</p></div>` : ""}
      <p class="play-record" id="play-record">${esc(playRecordText())}</p>
      ${bestLineText() ? `<p class="play-best">${esc(bestLineText())}</p>` : ""}
      <div id="play-collection">${endingCollectionMarkup()}</div>
      <div id="play-history">${playHistoryMarkup()}</div>
      <div class="play-ending-actions">
        <button class="button-primary" type="button" data-play="restart">再来一次</button>
        <button class="plain-button" type="button" data-play="share-result">${icon("link")}分享战绩</button>
        <button class="plain-button" type="button" data-play="back">回到副本</button>
      </div>
      <div class="play-next">
        <span class="play-next-label">接下来</span>
        <button class="small-link" type="button" data-play="next-daily">${icon("pulse")}试试今日副本</button>
        <button class="small-link" type="button" data-play="next-playbook">${icon("book")}看战绩册</button>
        <button class="small-link" type="button" data-play="next-generate">${icon("seed")}生成一份新的</button>
      </div>
    </section>`
      : "";

  return `<div class="play-shell">
    <header class="play-head">
      <div>
        <p class="eyebrow"><span class="eyebrow-rule"></span>PLAYTEST · ${esc(difficultyDisplayLabel(run.record))}${challengeDay ? ` · DAILY ${esc(challengeDay)}` : ""}</p>
        <h1>${esc(run.record.title || "副本")}</h1>
        <p class="play-sub">第 ${run.turn + 1} 回合 · 三条资源互相拉扯，选错真的会输</p>
      </div>
      <button class="plain-button" type="button" data-play="back">${icon("arrow")}回到副本</button>
    </header>

    ${(() => {
      const heroUrl = playArtMap.scene || run.record.sceneUrl || coverImageOf(run.record);
      const castItems = (run.record.entities || [])
        .map((entity, idx) => ({ name: entity.name, url: playArtMap["entity-" + idx] }))
        .filter((item) => item.url);
      return `<section class="play-visual" aria-label="副本画面">
        <div class="play-hero"><img src="${esc(heroUrl)}" alt="${esc(run.record.place || "副本")}场景" /><span class="play-hero-place">${esc(run.record.place || "")} · ${esc(run.record.dimension || "")}</span></div>
        ${castItems.length ? `<div class="play-cast">${castItems.map((c) => `<figure class="play-cast-card"><img src="${esc(c.url)}" alt="${esc(c.name)}" /><figcaption>${esc(c.name)}</figcaption></figure>`).join("")}</div>` : ""}
      </section>`;
    })()}

    <section class="play-stats" aria-label="资源">
      ${playStatMarkup(playResourceLabels(run.record).sanity, run.sanity, run.sanityMax, "sanity")}
      ${playStatMarkup("时间", run.time, 0, "time")}
      ${playStatMarkup(playResourceLabels(run.record).clue, run.clue, run.clueMax, "clue")}
    </section>

    ${playWorldHudMarkup(run)}

    ${
      run.status === "playing"
        ? `<p class="play-target">${playTargetText() ? esc(playTargetText()) : "第一次玩这份副本 —— 打完会记进战绩册。"}</p>`
        : ""
    }

    ${
      (run.record?.endings || []).length > 1
        ? `<section class="play-endings" aria-label="结局条件">
      <p class="play-endings-label">结局走向 · 对照着做</p>
      <ul>
        ${(run.record.endings || [])
          .map(
            (item, i) => `<li><span class="play-ending-no">${i + 1}</span><strong>${esc(item.title)}</strong><small>${esc(item.condition || "没有特定条件")}</small></li>`
          )
          .join("")}
      </ul>
    </section>`
        : ""
    }

    ${
      (run.record?.rules || []).length
        ? `<p class="play-rule-line">下一条${playResourceLabels(run.record).rule}${
            playEngine.nextRuleFor(run).knowable
              ? ""
              : `（${playResourceLabels(run.record).clue}还不够，照做会被反噬）`
          }：<strong>${esc(playEngine.nextRuleFor(run).rule || "")}</strong>
            <span class="play-rule-count">${playEngine.nextRuleFor(run).done}/${playEngine.nextRuleFor(run).total}</span>
          </p>`
        : ""
    }

    ${
      run.items?.length
        ? `<section class="play-inventory" aria-label="随身物品">
      <p class="play-inventory-label">${icon("seed")}随身物品 <span>${run.items.length} 件</span></p>
      <div class="play-inventory-row">${run.items
        .map((item) => `<span class="play-item" title="第 ${item.turn} 回合捡到">${esc(item.name)}</span>`)
        .join("")}</div>
    </section>`
        : ""
    }

    ${
      enc
        ? `<section class="play-scene">
      <p class="play-scene-kind">${enc.kind === "choice" ? "抉择" : enc.kind === "entity" ? "遭遇" : "场景"}</p>
      <h2>${esc(enc.title)}</h2>
      <p class="play-scene-text">${esc(enc.text)}</p>
      ${enc.hint ? `<p class="play-scene-hint">${esc(enc.hint)}</p>` : ""}
    </section>
    <section class="play-choices" aria-label="行动">
      <p class="play-hint">${playHintText(options.length)}</p>
      ${options
        .map(
          (option) => `<button class="play-choice" type="button" data-play-choice="${esc(option.id)}">
          <span class="play-choice-label">${esc(option.label)}</span>
          <span class="play-choice-desc">${esc(option.desc)}</span>
          ${option.note ? `<span class="play-choice-note">${esc(option.note)}</span>` : ""}
        </button>`
        )
        .join("")}
    </section>`
        : ""
    }
    ${endingBlock}

    <section class="play-log" aria-label="过程">
      ${recent
        .map((line) => `<p class="play-log-line" data-kind="${esc(line.kind)}"><span>$</span>${esc(line.text)}</p>`)
        .join("")}
    </section>
  </div>`;
}

function renderPlay() {
  root.innerHTML = playView();
  root.dataset.currentView = "play";
  document.body.dataset.currentView = "play";
  crumb.textContent = `试玩 · ${playRun.record.title || ""}`;
  document.querySelectorAll("[data-nav]").forEach((button) => button.classList.remove("is-active"));
  bindPlay();
  // 结算了就记一局，并持久化 V3.0 跨周目世界记忆
  if (playRun.status === "ended") {
    savePlayRun(playRun);
    persistWorldMemory(playRun);
  }
}

function playWorldHudMarkup(run) {
  const w = run?.world;
  if (!w) return "";
  const standingPct = Math.max(0, Math.min(100, Math.round(((w.faction?.standing ?? 0) + 100) / 2)));
  return `<section class="world-hud" id="world-hud" aria-label="V3 动态世界推演">
    <div class="world-hud-top">
      <div class="world-clock">
        <span class="world-badge">第 ${w.runCount || 1} 周目</span>
        <strong>${esc(w.clock?.phaseLabel || "初始阶段")} · ${esc(w.clock?.phaseTitle || "踏入现场")}</strong>
        <small>世界张力 ${w.clock?.tension ?? 15}%</small>
      </div>
      <div class="world-faction">
        <span>${esc(w.faction?.name || "场域秩序")}：<b>${esc(w.faction?.label || "中立")}</b>（${w.faction?.standing >= 0 ? `+${w.faction.standing}` : w.faction?.standing || 0}）</span>
        <span class="world-faction-bar"><i style="width:${standingPct}%"></i></span>
        ${(w.runCount || 1) > 1 || w.npcs?.some((n) => n.memories?.length) ? `<button class="small-link" type="button" data-world-action="reset">重置周目记忆</button>` : ""}
      </div>
    </div>
    <div class="world-npc-grid">${(w.npcs || [])
      .map(
        (npc) => `<article class="world-npc-card" data-attitude="${esc(npc.attitude)}">
          <div class="world-npc-head">
            <strong>${esc(npc.name)}</strong>
            <span class="world-att-pill">${esc(npc.attitude)} · ${npc.affinity >= 0 ? `+${npc.affinity}` : npc.affinity}</span>
          </div>
          <p class="world-npc-memo">${npc.memories?.length ? `记忆：${esc(npc.memories[npc.memories.length - 1])}` : "尚未与你建立过往记忆"}</p>
          ${run.status === "playing" ? `<button class="plain-button world-talk-btn" type="button" data-npc-talk="${esc(npc.name)}">${activeNpcChat === npc.name ? "收起交涉" : "与 TA 交涉"}</button>` : ""}
        </article>`
      )
      .join("")}</div>
    ${
      activeNpcChat && run.status === "playing"
        ? `<div class="world-npc-chat" id="world-npc-chat">
          <div class="world-chat-head"><strong>正在与「${esc(activeNpcChat)}」交涉</strong><small>对方会依据当前态度、好感与跨周目记忆回应</small></div>
          <div class="world-chat-quick">
            <button class="choice-chip" type="button" data-npc-quick="表明善意，询问这里需要遵守的规矩">表明善意</button>
            <button class="choice-chip" type="button" data-npc-quick="试探对方破绽，追问异常的真正源头">试探破绽</button>
            <button class="choice-chip" type="button" data-npc-quick="提出合作与交易，交换关键线索">提出交易</button>
          </div>
          <div class="world-chat-row">
            <input class="control" id="npc-chat-input" maxlength="180" placeholder="输入你想对 TA 说的话或试探行动…" />
            <button class="primary-button" type="button" data-world-action="send-npc">发送交涉</button>
          </div>
          <p class="v2-loading" id="npc-chat-status" hidden></p>
        </div>`
        : ""
    }
  </section>`;
}

function bindPlay() {
  // 用委托实现，重渲染后依然有效
  root.onclick = (event) => {
    const npcTalk = event.target.closest("[data-npc-talk]");
    if (npcTalk) {
      const target = npcTalk.dataset.npcTalk;
      activeNpcChat = activeNpcChat === target ? null : target;
      renderPlay();
      return;
    }
    const npcQuick = event.target.closest("[data-npc-quick]");
    if (npcQuick) {
      const input = document.querySelector("#npc-chat-input");
      if (input) input.value = npcQuick.dataset.npcQuick || "";
      return;
    }
    const worldAct = event.target.closest("[data-world-action]");
    if (worldAct) {
      const act = worldAct.dataset.worldAction;
      if (act === "reset") {
        api(`/api/world-state?scope=${encodeURIComponent(worldScopeKey(playRun.record))}`, { method: "DELETE" }).catch(() => {});
        playWorldMemory = null;
        activeNpcChat = null;
        playRun = playEngine.createRun(playRun.record);
        savePlaySnapshot(playRun);
        renderPlay();
        showToast("已重置该副本的跨周目世界记忆，回到第 1 周目。");
        return;
      }
      if (act === "send-npc" && activeNpcChat && playRun?.status === "playing") {
        const input = document.querySelector("#npc-chat-input");
        const status = document.querySelector("#npc-chat-status");
        const msg = input?.value?.trim() || "";
        if (!msg) {
          showToast("先输入你想说的话，或点上方快捷交涉。");
          return;
        }
        const npcState = playRun.world?.npcs?.find((n) => n.name === activeNpcChat);
        worldAct.disabled = true;
        if (status) {
          status.hidden = false;
          status.textContent = `正在等待「${activeNpcChat}」回应…`;
        }
        api("/api/play/npc-interact", {
          method: "POST",
          body: {
            record: playRun.record,
            npcState,
            worldClock: playRun.world?.clock,
            faction: playRun.world?.faction,
            message: msg,
          },
        })
          .then((res) => {
            const d = res?.data;
            if (!res?.ok || !d?.ok) {
              if (status) status.textContent = d?.message || "交涉未能完成，请重试。";
              return;
            }
            playRun = playEngine.applyNpcInteraction(playRun, activeNpcChat, d);
            renderPlay();
            showToast(d.clueHint ? `交涉成功 · 获得暗示：${d.clueHint}` : `「${activeNpcChat}」已回应并记住了这次交涉。`);
          })
          .catch(() => {
            if (status) status.textContent = "网络异常，交涉未完成。";
          })
          .finally(() => {
            worldAct.disabled = false;
          });
        return;
      }
    }
    const actionButton = event.target.closest("[data-play-choice]");
    if (actionButton) {
      playRun = playEngine.applyChoice(playRun, actionButton.dataset.playChoice);
      savePlaySnapshot(playRun);
      renderPlay();
      return;
    }
    // 结局屏上的「回放」：记录里存了完整选择序列，直接重演
    const replayButton = event.target.closest("[data-replay-id]");
    if (replayButton) {
      startReplay(replayButton.dataset.replayId);
      return;
    }
    const control = event.target.closest("[data-play]");
    if (!control) return;
    if (control.dataset.play === "restart") {
      activeNpcChat = null;
      playRun = playEngine.createRun(playRun.record, { worldMemory: playWorldMemory });
      savePlaySnapshot(playRun); // 重开等于把旧存档覆盖成新局
      renderPlay();
    } else if (control.dataset.play === "share-result") {
      sharePlayResult();
    } else if (control.dataset.play === "next-daily") {
      // 直接从结算屏跳去今日副本：换掉 currentRecord，startPlay 会重开一局
      startDailyPlay();
    } else if (control.dataset.play === "next-playbook") {
      root.onclick = null;
      playRun = null;
      challengeDay = null;
      renderView("playbook");
    } else if (control.dataset.play === "next-generate") {
      root.onclick = null;
      playRun = null;
      challengeDay = null;
      renderView("workbench");
    } else if (control.dataset.play === "back") {
      root.onclick = null;
      playRun = null;
      // 离开试玩就退出"每日副本"上下文，别把下一局算到今天的挑战里
      challengeDay = null;
      renderView("workbench");
    }
  };
}

/* ─────────────────────────────────────────── 战绩册 ─────────────────── */

let playbookData = null;

function playbookView() {
  const data = playbookData;
  if (!data) {
    return `<div class="playbook-shell"><p class="playbook-loading">正在整理你的战绩…</p></div>`;
  }
  const cases = data.cases || [];
  const daily = data.daily || { plays: 0, days: 0 };
  const series = data.series || [];

  /**
   * 我的系列。
   *
   * 战绩册原本是"一份副本一行"，但续作多了以后会变成一长串看不出关系。
   * 有系列就单独列一块：系列名用第一部标题，下面是顺序。
   */
  const seriesMarkup = series.length
    ? `<section class="playbook-series">
        <p class="eyebrow"><span class="eyebrow-rule"></span>SERIES</p>
        <h2>我的系列</h2>
        <div class="series-grid">
          ${series
            .map(
              (item) => `<article class="series-card${item.coverUrl ? " has-cover" : ""}" data-series-root="${esc(item.rootKey)}">
                ${item.coverUrl ? `<div class="series-card-cover"><img src="${esc(item.coverUrl)}" alt="" loading="lazy" /></div>` : ""}
                <div class="series-card-head">
                  <strong class="series-card-name">${esc(item.name || item.title)}</strong>
                  <span class="series-count">${item.count} 部</span>
                  <button class="series-rename" type="button" data-series-export="${esc(item.rootKey)}" title="把整个系列导成一个文件">导出</button>
                  <button class="series-rename" type="button" data-series-rename="${esc(item.rootKey)}" data-series-name="${esc(item.name || "")}" title="给系列起个名字">改名</button>
                </div>
                <ol class="series-card-list">
                  ${item.titles.map((t, i) => `<li><span>${String(i + 1).padStart(2, "0")}</span>${esc(t)}</li>`).join("")}
                </ol>
                <small class="series-card-foot">${esc(item.place || "")}</small>
              </article>`
            )
            .join("")}
        </div>
      </section>`
    : "";
  const rows = cases
    .map((item) => {
      const pct = item.endingsTotal ? Math.min(100, Math.round((item.endingsSeen / item.endingsTotal) * 100)) : 0;
      return `<article class="playbook-row" data-case="${esc(item.caseKey)}">
        <div class="playbook-main">
          <strong>${esc(item.title)}</strong>
          <small>${esc(item.place || "")}${item.place ? " · " : ""}${esc(item.difficulty)} · 最近 ${esc(String(item.lastAt || "").slice(5, 16).replace("T", " "))}</small>
        </div>
        <div class="playbook-stats">
          <span><b>${item.plays}</b> 局</span>
          <span>通关率 <b>${item.clearRate}%</b></span>
          <span>结局 <b>${item.endingsSeen}/${item.endingsTotal}</b></span>
        </div>
        <div class="playbook-bar" aria-hidden="true"><i style="width:${pct}%"></i></div>
      </article>`;
    })
    .join("");

  return `<div class="playbook-shell">
    <header class="playbook-head">
      <div>
        <p class="eyebrow"><span class="eyebrow-rule"></span>MY RECORDS</p>
        <h1>战绩册</h1>
        <p class="page-description">你玩过的副本、各自的通关率和结局收集进度。</p>
      </div>
      <div class="playbook-daily">
        <span class="playbook-daily-label">每日挑战</span>
        <strong>${daily.days || 0}</strong> 天 · <strong>${daily.plays || 0}</strong> 局
      </div>
    </header>
    ${seriesMarkup}
    ${
      cases.length
        ? `<div class="playbook-list">${rows}</div>`
        : `<div class="playbook-empty">
        <p>还没有试玩记录。</p>
        <p class="playbook-empty-hint">打开一份副本点「试玩」，或者去挑战今日副本——这里会自动记下每一局。</p>
        <button class="button-primary" type="button" data-nav="workbench">去挑一份副本</button>
      </div>`
    }
  </div>`;
}

async function loadPlaybook() {
  try {
    const res = await api("/api/plays/summary");
    playbookData = res.data?.ok ? res.data : { cases: [], daily: { plays: 0, days: 0 } };
  } catch {
    playbookData = { cases: [], daily: { plays: 0, days: 0 } };
  }
  if (document.body.dataset.currentView === "playbook") renderView("playbook");
}

/**
 * 账号总览：把"我在这站留下了什么"摊开。
 *
 * 六个数字，全是聚合值。不追求精确到每一次点击——
 * 要的是让人一眼看到自己积累了什么，所以只挑最能代表投入的几项。
 */
async function loadAccountOverview() {
  const box = document.querySelector("#account-overview");
  if (!box) return;
  try {
    const res = await api("/api/account/summary");
    const o = res.data?.overview;
    if (!o) throw new Error("empty");
    const item = (label, value, unit) =>
      `<div class="overview-item"><strong>${value}</strong><span>${unit}</span><small>${label}</small></div>`;
    accountOverviewData = o;
    box.innerHTML =
      item("云端副本", o.cases || 0, "份") +
      item("系列", o.series || 0, "个") +
      item("试玩", o.plays || 0, "局") +
      item("通关", o.clears || 0, "次") +
      item("收集结局", o.endings || 0, "个") +
      item("配图", o.images || 0, "张");
  } catch {
    box.innerHTML = `<p class="overview-loading">统计暂时取不到，稍后再试。</p>`;
  }
}

/**
 * 系列改名：就地编辑。
 *
 * 不用 window.prompt —— 部分浏览器/内嵌环境会直接拦掉，用户点了没反应。
 * 就地换成一个输入框，Enter 保存、Esc 取消，行为可预期也好测。
 */
document.addEventListener("click", async (event) => {
  /** 导出整个系列：一次拿到全部记录，拼成一份带目录的 Markdown */
  const exportBtn = event.target.closest("[data-series-export]");
  if (exportBtn) {
    if (exportBtn.dataset.busy === "1") return;
    exportBtn.dataset.busy = "1";
    try {
      const res = await api(`/api/cases/${encodeURIComponent(exportBtn.dataset.seriesExport)}/series?full=1`);
      const items = (res.data?.series || []).filter((item) => item.record);
      if (!items.length) {
        showToast("这个系列还没有可导出的内容。");
        return;
      }
      const name = items[0]?.seriesName || items[0]?.title || "系列";
      const lines = [`# ${name}`, `共 ${items.length} 部`, "", "## 目录", ""];
      items.forEach((item, i) => lines.push(`${i + 1}. ${item.title}`));
      lines.push("");
      items.forEach((item, i) => {
        lines.push("---", "");
        lines.push(`<!-- 第 ${i + 1} 部 / 共 ${items.length} 部 -->`, "");
        // 每部的标题降一级：整份文件只能有一个 H1（系列名）
        lines.push(recordToText(item.record).replace(/^# /, "## "));
        lines.push("");
      });
      downloadText(lines.join("\n"), `${name}.md`, "text/markdown;charset=utf-8");
      showToast(`已导出 ${items.length} 部。`);
    } catch {
      showToast("导出失败，请重试。");
    } finally {
      exportBtn.dataset.busy = "";
    }
    return;
  }

  const trigger = event.target.closest("[data-series-rename]");
  if (!trigger) return;
  const card = trigger.closest(".series-card");
  const nameEl = card?.querySelector(".series-card-name");
  if (!card || !nameEl || card.dataset.editing === "1") return;

  card.dataset.editing = "1";
  const original = nameEl.textContent;
  const wrap = document.createElement("span");
  wrap.className = "series-rename-form";
  wrap.innerHTML =
    `<input class="series-rename-input" maxlength="40" value="${esc(original)}" aria-label="系列名" />` +
    `<button type="button" data-series-save>保存</button>` +
    `<button type="button" data-series-cancel>取消</button>`;
  nameEl.replaceWith(wrap);
  const input = wrap.querySelector("input");
  input.focus();
  input.select();

  const cancel = () => {
    wrap.replaceWith(nameEl);
    card.dataset.editing = "";
  };

  wrap.querySelector("[data-series-cancel]").addEventListener("click", cancel);
  wrap.querySelector("[data-series-save]").addEventListener("click", async () => {
    const next = input.value.trim();
    try {
      const res = await api(`/api/cases/${encodeURIComponent(trigger.dataset.seriesRename)}/series`, {
        method: "PATCH",
        body: { name: next },
      });
      if (!res.data?.ok) throw new Error("failed");
      showToast(next ? "系列已改名。" : "已恢复默认名。");
      await loadPlaybook();
    } catch {
      showToast("改名失败，请重试。");
      cancel();
    }
  });

  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      wrap.querySelector("[data-series-save]").click();
    } else if (e.key === "Escape") {
      e.preventDefault();
      cancel();
    }
  });
});

/* ─────────────────────────────────────────── 云端保存与配图 ─────────── */

/** 当前副本在服务端的 key；只有登录并保存过才有 */
let currentCaseKey = null;

/** 把当前副本存到账号下，返回 caseKey */
async function persistCase(record) {
  const res = await api("/api/cases", {
    method: "POST",
    // 续作要挂到前作上：服务端会校验父副本确实属于自己
    body: { record, ...(pendingSeries?.parentKey ? { parentKey: pendingSeries.parentKey } : {}) },
  });
  if (!res.data?.ok) return null;
  currentCaseKey = res.data.caseKey;
  // 存住了就消耗掉续作上下文，下一次生成才是全新的一份
  if (pendingSeries) clearSeries();
  await syncCloudCases();
  return currentCaseKey;
}

function setArtProgress(text) {
  const el = document.querySelector("#art-progress");
  if (el) el.textContent = text || "";
}

/** 把一张图填进对应槽位 */
function fillArtSlot(target, url) {
  const slot = document.querySelector(`[data-art-target="${target}"]`);
  if (!slot) return;
  const img = slot.querySelector("img");
  const placeholder = slot.querySelector(".art-placeholder");
  if (!img) return;
  img.src = url;
  img.hidden = false;
  if (placeholder) placeholder.remove();
  slot.dataset.state = "ready";

  // 场景图同时当封面用。
  // 之前封面永远停在预设素材上，用户看到的下方配图和自己生成的东西对不上，
  // 直观感受就是"右侧没变成生成的内容"。
  if (target === "scene") {
    applySceneCover(url);
    patchStoredScene(currentRecord?.id, url);
  }
}

/**
 * 把生成出来的场景图记到本机记录上。
 *
 * 档案库的卡片读 record.sceneUrl；不写回去的话，
 * 每次回头看历史，封面永远是同一张预设素材（用户反馈"图片不太对"）。
 */
function patchStoredScene(recordId, url) {
  if (!recordId || !url) return;
  if (currentRecord && currentRecord.id === recordId) currentRecord.sceneUrl = url;
  for (const key of [HISTORY_KEY, SAVED_KEY]) {
    const list = readStore(key);
    let changed = false;
    for (const item of list) {
      if (item && item.id === recordId && item.sceneUrl !== url) {
        item.sceneUrl = url;
        changed = true;
      }
    }
    if (changed) writeStore(key, list);
  }
  // 服务端档案的列表也缓存在内存里，图出来后要一起更新，
  // 否则进档案库看到的还是保存那一刻（没有图）的状态
  for (const item of cloudCases) {
    if (item && item.id === recordId && !item.sceneUrl) item.sceneUrl = url;
  }
}

/** 在顶部封面挂一个轻提示：配图还在后台逐张画，避免用户盯着预设封面以为没画 */
function setCoverIllustrating(on, text = "") {
  const box = document.querySelector("#case-cover");
  if (!box) return;
  let tag = box.querySelector(".cover-loading-tag");
  if (!on) {
    if (tag) tag.remove();
    return;
  }
  if (!tag) {
    tag = document.createElement("span");
    tag.className = "cover-loading-tag";
    box.appendChild(tag);
  }
  tag.textContent = text || "正在绘制 AI 配图…";
}

/**
 * 代理超时（504）或短断网时，服务端可能其实已经落盘成功了。
 * 查一次 /api/cases/<key>/images，若目标已 ready 直接挂回，不白报错。
 */
async function recoverReadyImage(caseKey, target) {
  if (!caseKey || !target) return null;
  await new Promise((r) => window.setTimeout(r, 1500));
  try {
    const res = await api(`/api/cases/${encodeURIComponent(caseKey)}/images`);
    const hit = (res.data?.images || []).find((img) => img.target === target && img.status === "ready" && img.url);
    return hit ? `${hit.url}?v=${Date.now()}` : null;
  } catch {
    return null;
  }
}

/** 用生成的场景图替换封面，并挂一个"AI 生成"标记 */
function applySceneCover(url) {
  const cover = document.querySelector("#case-image");
  if (!cover || !url) return;
  cover.src = url;
  cover.dataset.generated = "true";
  const box = document.querySelector("#case-cover");
  if (box) {
    box.dataset.generated = "true";
    const loadingTag = box.querySelector(".cover-loading-tag");
    if (loadingTag) loadingTag.remove();
    if (!box.querySelector(".cover-generated-tag")) {
      const tag = document.createElement("span");
      tag.className = "cover-generated-tag";
      tag.textContent = "AI 场景图";
      box.appendChild(tag);
    }
  }
  // 场景图已经在封面上了，配图区不再重复放一张
  const slot = document.querySelector('[data-art-target="scene"]');
  if (slot) slot.dataset.usedAsCover = "true";
  const note = document.querySelector("#art-progress");
  if (note && !note.textContent) note.textContent = "场景图已用于上方封面";
}

/** 换副本时把封面退回预设素材，避免张冠李戴 */
function resetCover(record) {
  const cover = document.querySelector("#case-image");
  if (!cover) return;
  cover.src = coverImageOf(record);
  cover.alt = `${record.place}场景`;
  delete cover.dataset.generated;
  const box = document.querySelector("#case-cover");
  if (box) {
    delete box.dataset.generated;
    const tag = box.querySelector(".cover-generated-tag");
    if (tag) tag.remove();
    const loadingTag = box.querySelector(".cover-loading-tag");
    if (loadingTag) loadingTag.remove();
  }
}

function markArtSlot(target, state, note) {
  const slot = document.querySelector(`[data-art-target="${target}"]`);
  if (!slot) return;
  slot.dataset.state = state;
  if (note) {
    const em = slot.querySelector(".art-placeholder em");
    if (em) em.textContent = note;
  }
}

/**
 * 逐张生成配图。
 *
 * 为什么串行而不是并发：上游生图并发通常只有 1，
 * 一次性打 4 个只会排队，还可能被限流。串行还能让用户一张张看到结果。
 */
/** 把服务端返回的配图状态同步到当前工作台 DOM，返回是否还有在途（pending）任务 */
function applyImagesSnapshot(caseKey, images = []) {
  const totalSlots = document.querySelectorAll("[data-art-target]").length || images.length;
  let ready = 0;
  let pending = 0;
  let failed = 0;

  for (const item of images) {
    const slot = document.querySelector(`[data-art-target="${item.target}"]`);
    if (item.status === "ready") {
      ready += 1;
      if (slot && slot.dataset.state !== "ready") {
        fillArtSlot(item.target, `/media/${caseKey}/${item.target}?v=${Date.now()}`);
      } else if (item.target === "scene" && !document.querySelector("#case-cover")?.dataset.generated) {
        applySceneCover(`/media/${caseKey}/${item.target}?v=${Date.now()}`);
      }
    } else if (item.status === "pending") {
      pending += 1;
      if (slot) {
        const em = slot.querySelector(".art-placeholder em");
        if (em) {
          if (!slot.dataset.origLabel) slot.dataset.origLabel = em.textContent || "";
          em.textContent = `${slot.dataset.origLabel || "配图"} · 后台绘制中…`;
        }
        slot.dataset.state = "loading";
      }
    } else if (item.status === "failed") {
      failed += 1;
      if (slot) {
        markArtSlot(item.target, "failed", item.error && /额度/.test(item.error) ? "额度用完" : "没画出来（可点重画）");
      }
    }
  }

  if (pending > 0) {
    const done = ready + failed;
    const stepText = `${Math.min(done + 1, totalSlots)} / ${totalSlots}`;
    setArtProgress(`后台绘制中（已完成 ${ready} / ${totalSlots}，切页或试玩不中断）…`);
    if (!document.querySelector("#case-cover")?.dataset.generated) {
      setCoverIllustrating(true, `正在绘制 AI 配图 ${stepText}…`);
    }
    return true;
  }

  setCoverIllustrating(false);
  if (images.length) {
    setArtProgress(failed ? `完成 ${ready} 张，${failed} 张失败（可重试）` : `完成 ${ready} 张`);
  }
  return false;
}

/** 轻量轮询服务端后台配图队列：离开工作台自动停轮询，但服务端队列继续画 */
async function pollCaseImages(caseKey, token) {
  if (!caseKey) return;
  try {
    for (let round = 0; round < 160; round += 1) {
      if (token !== illustrateToken || currentCaseKey !== caseKey) return;
      await new Promise((r) => window.setTimeout(r, 3000));
      if (token !== illustrateToken || currentCaseKey !== caseKey) return;
      try {
        const res = await api(`/api/cases/${encodeURIComponent(caseKey)}/images`);
        if (token !== illustrateToken || currentCaseKey !== caseKey) return;
        const stillPending = applyImagesSnapshot(caseKey, res.data?.images || []);
        if (!stillPending) {
          syncCloudCases().catch(() => {});
          return;
        }
      } catch {
        /* 单次轮询抖动不中断，下一轮继续 */
      }
    }
  } finally {
    if (token === illustrateToken) {
      illustrateBusy = false;
      setCoverIllustrating(false);
    }
  }
}

async function illustrateCurrent({ force = false } = {}) {
  if (!account.images) {
    showToast("服务端还没配置生图通道。");
    return;
  }

  const record = currentRecord;
  if (force && illustrateBusy) cancelIllustration();
  if (illustrateBusy) return;
  illustrateBusy = true;
  const token = ++illustrateToken;

  try {
    if (!currentCaseKey) {
      const key = await persistCase(record);
      if (token !== illustrateToken) return;
      if (!key) {
        setArtProgress("保存副本失败，配图未开始");
        illustrateBusy = false;
        return;
      }
    }
    const targetKey = currentCaseKey;
    if (force) {
      // 重新生成要先把旧图从界面上撤下来，否则看起来像没反应
      resetCover(record);
      document.querySelectorAll(".art-slot").forEach((slot) => {
        const img = slot.querySelector("img");
        if (img) {
          img.hidden = true;
          img.removeAttribute("src");
        }
        delete slot.dataset.usedAsCover;
        slot.dataset.state = "pending";
      });
    }

    const res = await api(`/api/cases/${encodeURIComponent(targetKey)}/illustrate`, {
      method: "POST",
      body: { force },
    });
    if (token !== illustrateToken) return;
    if (!res.data?.ok) {
      setArtProgress(res.data?.message || "启动后台配图失败");
      if (res.data?.message) showToast(res.data.message);
      illustrateBusy = false;
      setCoverIllustrating(false);
      return;
    }

    const stillPending = applyImagesSnapshot(targetKey, res.data.images || []);
    if (stillPending) {
      // 不阻塞当前函数，交由轻量轮询持续回填
      pollCaseImages(targetKey, token);
      return;
    }
    illustrateBusy = false;
    syncCloudCases().catch(() => {});
  } catch {
    if (token === illustrateToken) {
      setArtProgress("触发配图失败，可点「重新生成配图」重试");
      illustrateBusy = false;
      setCoverIllustrating(false);
    }
  }
}


/**
 * 只重画一张。
 *
 * 与整批 illustrateCurrent 共用 illustrateToken：
 * 换副本/重渲染时旧轮次作废，单张重画也一起作废，避免往失效节点里塞图。
 */
async function illustrateOne(target) {
  if (!account.images) {
    showToast("服务端还没配置生图通道。");
    return;
  }
  if (redoBusy.has(target)) return;
  const slot = document.querySelector(`[data-art-target="${target}"]`);
  if (slot?.dataset.state === "loading") {
    showToast("这张正在绘制中，稍等片刻…");
    return;
  }
  if (!currentCaseKey) {
    const key = await persistCase(currentRecord);
    if (!key) {
      showToast("保存副本失败，没法单独重画。");
      return;
    }
  }

  redoBusy.add(target);
  const token = illustrateToken;
  const button = slot?.querySelector("[data-redo]");
  if (slot) slot.dataset.state = "loading";
  if (button) {
    button.disabled = true;
    button.dataset.label = button.textContent;
    button.textContent = "重画中…";
  }

  try {
    const res = await api("/api/illustrate", { method: "POST", body: { caseKey: currentCaseKey, target } });
    if (token !== illustrateToken) return;
    if (res.data?.ok && res.data.url) {
      // 重画成功后要先把旧图标成失效，再填新图，否则看起来像没变
      if (slot) {
        const img = slot.querySelector("img");
        if (img) img.hidden = true;
        slot.dataset.usedAsCover = slot.dataset.usedAsCover; // 保留原状态
      }
      fillArtSlot(target, `${res.data.url}?v=${Date.now()}`);
      setArtProgress("已重画 1 张");
      showToast("这张已重画。");
    } else if (res.data?.kind === "image-quota") {
      if (slot) slot.dataset.state = "failed";
      setArtProgress(res.data.message || "配图额度用完了");
      showToast(res.data.message || "配图额度用完了。");
    } else {
      const recovered = !res.data ? await recoverReadyImage(currentCaseKey, target) : null;
      if (token !== illustrateToken) return;
      if (recovered) {
        fillArtSlot(target, recovered);
        setArtProgress("已重画 1 张");
        showToast("这张已重画。");
        return;
      }
      markArtSlot(target, "failed", "没画出来（可再试）");
      showToast(res.data?.message || "这张没画出来，可以再试一次。");
    }
  } catch {
    const recovered = await recoverReadyImage(currentCaseKey, target);
    if (token === illustrateToken && recovered) {
      fillArtSlot(target, recovered);
      setArtProgress("已重画 1 张");
      showToast("这张已重画。");
      return;
    }
    markArtSlot(target, "failed", "网络异常（可再试）");
    showToast("网络异常，重画失败。");
  } finally {
    redoBusy.delete(target);
    if (button) {
      button.disabled = false;
      button.textContent = button.dataset.label || "重画";
    }
  }
}

/** 打开一份已有副本或切回工作台时，把已画好的图挂回去；若后台仍在画则续上轮询 */
async function loadCaseImages(caseKey) {
  if (!caseKey) return;
  try {
    const res = await api(`/api/cases/${encodeURIComponent(caseKey)}/images`);
    if (currentCaseKey !== caseKey) return;
    const images = res.data?.images || [];
    const stillPending = applyImagesSnapshot(caseKey, images);
    if (stillPending && !illustrateBusy) {
      illustrateBusy = true;
      const token = ++illustrateToken;
      pollCaseImages(caseKey, token);
    }
  } catch {
    /* 拿不到已生成的图不影响看副本 */
  }
}

async function probeService() {
  try {
    const response = await fetch("/api/health", { headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    serviceState = {
      ready: Boolean(data.configured),
      model: data.model || "",
      dailyUsed: Number(data.dailyUsed) || 0,
      dailyCap: Number(data.dailyCap) || 0,
      imageQueueLength: Number(data.imageQueueLength) || 0,
    };
  } catch {
    serviceState = { ready: false, model: "", dailyUsed: 0, dailyCap: 0 };
  }
  reflectServiceState();
  return serviceState.ready;
}

/** 侧栏额度：接服务端真实计数，别再显示写死的 03 / 03 */
function reflectQuota() {
  const left = document.querySelector("#quota-left");
  const total = document.querySelector("#quota-total");
  const note = document.querySelector("#quota-note");
  if (!left || !total || !note) return;

  const cap = serviceState.dailyCap;
  const used = serviceState.dailyUsed;
  if (!cap) {
    left.textContent = "—";
    total.textContent = "/ —";
    note.textContent = "服务端未上报额度";
    return;
  }
  left.textContent = String(Math.max(0, cap - used)).padStart(2, "0");
  total.textContent = `/ ${cap}`;
  note.textContent = used > 0 ? `今日已用 ${used} 次 · 服务端按天重置` : "今日还没用 · 服务端按天重置";
}

/** 把服务状态写进侧栏与表单脚注，避免"看起来能生成其实不能" */
function resolveServicePhase() {
  if (inflight) return "generating";
  if (serviceState.ready === null) return "checking";
  if (serviceState.ready === false) return "demo";
  if (serviceState.imageQueueLength > 0) return "busy";
  return "connected";
}

function reflectServiceState() {
  const phase = resolveServicePhase();
  const badgeText = {
    checking: "检测服务中",
    generating: "正在构建世界",
    busy: "AI 服务排队中",
    connected: "AI 服务已连接",
    demo: "演示模式",
  }[phase];
  const badge = document.querySelector(".model-live");
  if (badge) {
    badge.innerHTML = `<i></i> ${badgeText}`;
    badge.classList.toggle("is-live", phase === "connected" || phase === "generating" || phase === "busy");
  }
  reflectQuota();

  const footnote = document.querySelector(".form-footnote");
  if (footnote) {
    footnote.innerHTML =
      phase === "demo"
        ? `${icon("lock")}演示模式 · 当前使用预设样例`
        : phase === "checking"
          ? `${icon("pulse")}正在连接 AI 服务…`
          : phase === "generating"
            ? `${icon("pulse")}正在构建副本世界（6 阶段流水线）`
            : `${icon("pulse")}AI 服务已连接 · 生成约 1-3 分钟`;
  }

  // 严格互斥：仅在明确处于 demo 模式时写入并展示演示提示，避免与「已连接」文案矛盾
  const banner = document.querySelector("#demo-banner");
  if (banner) {
    if (phase === "demo") {
      banner.hidden = false;
      banner.innerHTML = `${icon("lock")}演示模式：当前使用预设样例，不会调用模型。`;
    } else {
      banner.hidden = true;
      banner.innerHTML = "";
    }
  }

  const footerMode = document.querySelector("#footer-mode");
  if (footerMode) {
    footerMode.textContent =
      phase === "checking"
        ? "正在检测生成服务"
        : phase === "demo"
          ? "演示模式 · 预设样例"
          : `AI 服务已连接 · ${serviceState.model || "服务端代理"}`;
  }
}

/** 提交给服务端的参数：只发白名单字段 */
function collectGenerationInput() {
  const value = (selector) => document.querySelector(selector)?.value?.trim() || "";
  return {
    genre: currentSettings.genre,
    dimension: value("#dimension-select"),
    difficulty: currentSettings.level,
    difficultyLabel: difficultyNameFor(currentSettings.genre, currentSettings.level),
    place: value("#place-select"),
    fear: value("#source-select"),
    task: value("#goal-select"),
    type: currentSettings.type.join(" · ") || "恐怖探索",
    size: currentSettings.size,
    style: currentSettings.style,
    prompt: value("#description-input"),
    title: value("#title-input"),
    mechanism: value("#mechanism-input"),
    cost: value("#cost-input"),
    // 续作上下文：服务端只取少量特征写进提示词
    ...(pendingSeries ? { series: pendingSeries } : {}),
  };
}

const ERROR_TEXT = {
  unconfigured: "服务端还没配置模型通道，当前是演示模式。",
  quota: "今天的生成额度用完了，明天再来。",
  ratelimit: "请求太频繁，休息一会儿再试。",
  auth: "模型通道鉴权失败，需要管理员检查服务端配置。",
  timeout: "生成超时了。这个模型比较慢，重试一次通常能成。",
  truncated: "模型把输出预算用完还没写完，需要服务端放宽 token 上限。",
  network: "连不上生成服务，检查网络后重试。",
  empty: "模型返回了空内容，重试一次。",
  upstream: "模型服务返回了错误，重试一次；持续失败请检查服务端配置。",
  server: "服务端内部错误，重试一次。",
  badinput: "提交的参数有问题。",
};

/** 把后端失败翻译成人话，尽量带上具体字段 */
function explainFailure(data) {
  if (data.kind === "mirrored-rules") {
    return "生成的规则里有一对互相取反的条目（那样无解），自动重试仍未避开。换个维度再试。";
  }
  if (data.kind === "malformed") {
    return `模型这次没按结构写：${data.message || data.field || "结构"}。重试一次通常就好。`;
  }
  return ERROR_TEXT[data.kind] || `生成失败（${data.kind}）`;
}

/** 生成状态条：加载 / 成功 / 演示 / 空内容 / 超时 / 错误 */
/* ─────────────────────────────────────────────────────────────────────
   构造过程控制台
   ─────────────────────────────────────────────────────────────────────
   等 1-3 分钟只看到"正在生成"会让人以为卡死。所以把服务端能给的都摊开：
   阶段、耗时、模型思考增量、正文增量、token 用量、校验结果。

   性能上必须批处理：模型每秒吐几十个 delta，逐个改 DOM 会把主线程打满，
   所以先进队列，用 requestAnimationFrame 合并成一次写入。
   ───────────────────────────────────────────────────────────────────── */

const consoleFeed = {
  startedAt: 0,
  timer: 0,
  queued: [],
  raf: 0,
  maxBlocks: 400,
  open: true,
  // 切到别的页面时 DOM 会被重建，但请求还在跑。
  // 把已经写过的操作留一份，回来时原样重放，用户看到的是"接上"而不是"重新开始"。
  history: [],
};

function consoleBody() {
  return document.querySelector("#console-body");
}

function consoleTimerEl() {
  return document.querySelector("#console-timer");
}

function startConsoleTimer() {
  stopConsoleTimer();
  consoleFeed.startedAt = performance.now();
  consoleFeed.timer = window.setInterval(() => {
    const el = consoleTimerEl();
    if (el) el.textContent = `${((performance.now() - consoleFeed.startedAt) / 1000).toFixed(1)}s`;
  }, 100);
}

function stopConsoleTimer() {
  if (consoleFeed.timer) {
    window.clearInterval(consoleFeed.timer);
    consoleFeed.timer = 0;
  }
}

function openConsole() {
  const box = document.querySelector("#build-console");
  if (!box) return;
  box.hidden = false;
  box.dataset.collapsed = "false";
  const body = consoleBody();
  if (body) body.textContent = "";
  const stages = document.querySelector("#console-stages");
  if (stages) stages.innerHTML = "";
  consoleFeed.queued = [];
  consoleFeed.history = [];
  if (consoleFeed.raf) {
    cancelAnimationFrame(consoleFeed.raf);
    consoleFeed.raf = 0;
  }
  startConsoleTimer();
  const toggle = box.querySelector('[data-action="toggle-console"]');
  if (toggle) {
    toggle.textContent = "收起";
    toggle.setAttribute("aria-expanded", "true");
  }
}

/** 把一条操作排进队列，由 rAF 统一写 DOM */
function consoleEnqueue(op) {
  if (!consoleFeed.open) return;
  consoleFeed.queued.push(op);
  consoleFeed.history.push(op);
  // 只留最近若干条：历史是给"切回来重放"用的，不是日志归档
  if (consoleFeed.history.length > 600) {
    consoleFeed.history.splice(0, consoleFeed.history.length - 600);
  }
  if (!consoleFeed.raf) consoleFeed.raf = requestAnimationFrame(flushConsole);
}

function flushConsole() {
  consoleFeed.raf = 0;
  const queued = consoleFeed.queued;
  consoleFeed.queued = [];
  renderConsoleOps(queued);
}

/** 把一批操作写进控制台 DOM；重放历史时也走这里，保证两边长得一样 */
function renderConsoleOps(queued) {
  const body = consoleBody();
  if (!body || !queued.length) return;

  const elapsed = () => `${((performance.now() - consoleFeed.startedAt) / 1000).toFixed(1)}s`;
  const frag = document.createDocumentFragment();

  /**
   * 跟踪"当前流块"。
   *
   * 不能用 body.lastElementChild 判断：同一批里新块还没挂到 body 上，
   * 读到的永远是旧节点，结果每个增量都新建一个块，
   * 屏幕上就会出现一排重复的「产出」标签（实测踩到）。
   */
  let currentStream = body.lastElementChild;
  if (currentStream && currentStream.dataset) {
    if (currentStream.dataset.stream !== "reasoning" && currentStream.dataset.stream !== "content") {
      currentStream = null;
    }
  } else {
    currentStream = null;
  }

  for (const op of queued) {
    if (op.kind === "log") {
      const line = document.createElement("div");
      line.className = `console-line is-${op.level || "info"}`;
      const stamp = document.createElement("span");
      stamp.className = "console-t";
      stamp.textContent = `[${elapsed()}]`;
      const text = document.createElement("span");
      text.className = "console-m";
      text.textContent = op.text;
      line.append(stamp, text);
      frag.appendChild(line);
      // 日志行打断流：下一条增量要另起一块
      currentStream = null;
      continue;
    }

    // reasoning / content：接到同类型的流块上，形成连续滚动的段落
    if (!currentStream || currentStream.dataset.stream !== op.kind) {
      const block = document.createElement("div");
      block.className = `console-stream is-${op.kind}`;
      block.dataset.stream = op.kind;
      const tag = document.createElement("span");
      tag.className = "console-stream-tag";
      tag.textContent = op.kind === "reasoning" ? "思考" : "产出";
      block.appendChild(tag);
      frag.appendChild(block);
      currentStream = block;
    }
    const span = document.createElement("span");
    span.textContent = op.delta;
    currentStream.appendChild(span);
  }

  body.appendChild(frag);
  // 长输出会把节点堆到几万，留最近若干块就够看
  while (body.childElementCount > consoleFeed.maxBlocks) body.removeChild(body.firstElementChild);
  body.scrollTop = body.scrollHeight;
}

/** 把历史重画一遍：切走再回来时，控制台要接上而不是空着 */
function replayConsole() {
  const body = consoleBody();
  if (!body) return;
  body.textContent = "";
  if (!consoleFeed.history.length) return;
  renderConsoleOps(consoleFeed.history.slice());
}

/**
 * 回到工作台时把生成状态接回来。
 *
 * 背景：生成请求是全局的（一个 inflight），但控制台和按钮是页面局部的。
 * 用户切到别的页面时 DOM 被重建，请求还在跑——不恢复的话，
 * 他看到的是一份空白的控制台，点按钮又被 inflight 静默挡住，
 * 表现就是"点了没反应"。
 */
function restoreGenerationUi() {
  const button = document.querySelector("#generate-button");
  if (!button) return;

  if (inflight) {
    const box = document.querySelector("#build-console");
    if (box) {
      box.hidden = false;
      box.dataset.collapsed = "false";
    }
    replayConsole();
    const startedAt = consoleFeed.startedAt;
    const elapsed = startedAt ? Math.round((performance.now() - startedAt) / 1000) : 0;
    setGenerating(
      true,
      elapsed
        ? `上一次生成还在进行（已 ${elapsed} 秒），等它结束或点「取消」。`
        : "上一次生成还在进行，等它结束或点「取消」。"
    );
    // 计时器在切页面时可能已被 stop，接回来
    if (startedAt && !consoleFeed.timer) {
      consoleFeed.timer = window.setInterval(() => {
        const el = consoleTimerEl();
        if (el) el.textContent = `${((performance.now() - consoleFeed.startedAt) / 1000).toFixed(1)}s`;
      }, 100);
    }
    return;
  }

  // 不在生成中：如果离开期间已经生成完，回来时告诉用户结果在哪
  if (lastFinishedTitle && !lastFinishedShown) {
    lastFinishedShown = true;
    showToast(`上次生成已完成：${lastFinishedTitle}，已存进「我的副本」。`);
  }
  // 切回工作台时自动挂回当前副本的已落盘/在途配图
  if (currentCaseKey) loadCaseImages(currentCaseKey);
}

function consoleLog(text, level = "info") {
  consoleEnqueue({ kind: "log", text, level });
}

function consoleDelta(kind, delta) {
  consoleEnqueue({ kind, delta });
}

function consoleStage(label, detail) {
  const stages = document.querySelector("#console-stages");
  if (!stages) return;
  stages.querySelectorAll(".stage-chip").forEach((chip) => {
    chip.dataset.state = "done";
  });
  const chip = document.createElement("span");
  chip.className = "stage-chip";
  chip.dataset.state = "active";
  chip.textContent = detail ? `${label} · ${detail}` : label;
  stages.appendChild(chip);
}

/**
 * 流式生成。用 fetch 读 SSE，而不是 EventSource：
 * EventSource 只能 GET，而生成要带表单参数。
 *
 * 失败或服务端不支持流式时，退回原来的非流式接口，功能不降级。
 */
async function requestGenerationStream() {
  if (inflight) {
    // 静默 return 会表现成"按钮点了没反应"。这里必须说一句，并把控制台露出来
    showToast("上一次生成还没结束，等它完成或点「取消」。");
    revealConsole();
    return;
  }
  const input = collectGenerationInput();
  // 开始新一轮生成时取消上一份副本还没画完的配图，避免旧锁挡住新副本配图
  cancelIllustration();
  const controller = new AbortController();
  inflight = controller;
  const timer = window.setTimeout(() => controller.abort("timeout"), GENERATE_TIMEOUT_MS);

  openConsole();
  setGenerating(true);
  revealConsole();

  let donePayload = null;
  let errorPayload = null;

  try {
    const response = await fetch("/api/generate/stream", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
      body: JSON.stringify(input),
      signal: controller.signal,
    });

    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("text/event-stream")) {
      // 服务端没给流（旧版本/被中间层改写）：退回普通接口
      const data = contentType.includes("application/json") ? await response.json().catch(() => null) : null;
      stopConsoleTimer();
      if (data && !data.ok) {
        setGenerateStatus(data.kind === "timeout" ? "timeout" : "error", explainFailure(data));
        return;
      }
      await requestGeneration();
      return;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    const handleEvent = (event, payload) => {
      if (!payload) return;
      if (event === "stage") consoleStage(payload.label || payload.name, payload.detail);
      else if (event === "log") consoleLog(payload.text, payload.level);
      else if (event === "reasoning") consoleDelta("reasoning", payload.delta);
      else if (event === "content") consoleDelta("content", payload.delta);
      else if (event === "usage") {
        const parts = [];
        if (payload.prompt_tokens) parts.push(`输入 ${payload.prompt_tokens}`);
        if (payload.completion_tokens) parts.push(`输出 ${payload.completion_tokens}`);
        if (payload.reasoning_tokens) parts.push(`其中思考 ${payload.reasoning_tokens}`);
        if (parts.length) consoleLog(`token 用量：${parts.join(" / ")}`);
      } else if (event === "done") donePayload = payload;
      else if (event === "error") errorPayload = payload;
    };

    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let index;
      while ((index = buffer.indexOf("\n\n")) >= 0) {
        const raw = buffer.slice(0, index);
        buffer = buffer.slice(index + 2);
        let event = "message";
        const dataLines = [];
        for (const line of raw.split("\n")) {
          if (line.startsWith("event:")) event = line.slice(6).trim();
          else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
        }
        if (!dataLines.length) continue;
        let payload = null;
        try {
          payload = JSON.parse(dataLines.join("\n"));
        } catch {
          payload = null;
        }
        handleEvent(event, payload);
      }
    }

    if (donePayload?.record) {
      const record = donePayload.record;
      // 用户可能已经切到别的页面：等它回来再告诉他结果在哪
      lastFinishedTitle = record.title || "新副本";
      lastFinishedShown = false;
      currentRecord = record;
      currentCaseKey = null;
      updatePreview(record);
      pushHistory(record);
      setGenerateStatus(
        "success",
        donePayload.attempts > 1 ? `生成完成（第 ${donePayload.attempts} 次尝试通过），已存入历史。` : donePayload.salvaged?.length ? `生成完成（自动修正 ${donePayload.salvaged.length} 处结构问题），已存入历史。` : "生成完成，已存入历史。"
      );
      // 生成完成后自动收起原始 JSON 控制台，保持左栏清爽（随时可点「展开」回看）
      const consoleBox = document.querySelector("#build-console");
      if (consoleBox) {
        consoleBox.dataset.collapsed = "true";
        consoleFeed.open = false;
        const toggleBtn = consoleBox.querySelector('[data-action="toggle-console"]');
        if (toggleBtn) {
          toggleBtn.textContent = "展开";
          toggleBtn.setAttribute("aria-expanded", "false");
        }
      }
      revealPreview();
      showContentWarnings(donePayload.warnings);
      showToast("副本生成完成。");

      // 游客也保存并配图：服务端会给这个浏览器一个隐藏身份，隔离照旧
      persistCase(record)
        .then((key) => {
          if (key) return illustrateCurrent();
          setArtProgress("副本保存未完成，配图未自动开始（可点「重新生成配图」）");
          return null;
        })
        .catch(() => {
          setArtProgress("副本保存未完成，配图未自动开始（可点「重新生成配图」）");
        });
      // 人还在这页：已经看见了，别再在切回来时重复提示一次
      lastFinishedShown = Boolean(document.querySelector("#generate-button"));
      return;
    }

    const failure = errorPayload || { kind: "server", message: "生成失败" };
    const kind = failure.kind === "malformed" || failure.kind === "mirrored-rules" ? "malformed" : failure.kind;
    setGenerateStatus(kind === "timeout" ? "timeout" : "error", explainFailure(failure));
    revealPreview();
  } catch (error) {
    if (error?.name === "AbortError" && error?.message === "timeout") {
      setGenerateStatus("timeout", ERROR_TEXT.timeout);
      consoleLog("超时中止", "error");
    } else if (error?.name === "AbortError") {
      setGenerateStatus("idle", "已取消本次生成。");
      consoleLog("已取消", "warn");
    } else {
      // 断网和"服务端出错"看起来都是网络错误，但用户该做的不一样
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        setGenerateStatus("error", "网络已断开，检查一下连接再重试。");
        showOfflineBanner("生成中断：网络已断开");
      } else {
        setGenerateStatus("error", ERROR_TEXT.network);
      }
      consoleLog(`网络异常：${String(error?.message || error)}`, "error");
    }
    revealPreview();
  } finally {
    window.clearTimeout(timer);
    stopConsoleTimer();
    const elapsed = consoleTimerEl();
    if (elapsed && consoleFeed.startedAt) {
      elapsed.textContent = `${((performance.now() - consoleFeed.startedAt) / 1000).toFixed(1)}s`;
    }
    inflight = null;
    setGenerating(false);
  }
}

function setGenerateStatus(state, message = "") {
  const bar = document.querySelector("#generate-status");
  if (!bar) return;
  bar.dataset.state = state;
  bar.hidden = state === "idle";
  const text = bar.querySelector(".status-text");
  if (text) text.textContent = message;
  const retry = bar.querySelector('[data-action="retry-generate"]');
  if (retry) retry.hidden = !["error", "timeout", "empty", "malformed"].includes(state);
}

function setGenerating(on, message = "") {
  const button = document.querySelector("#generate-button");
  const cover = document.querySelector("#case-cover");
  if (button) {
    button.disabled = on;
    button.innerHTML = on ? `${icon("refresh")}正在生成…` : `${icon("seed")}开始生成`;
  }
  if (cover) cover.classList.toggle("loading-cover", on);
  if (on) setGenerateStatus("loading", message || "正在生成，通常 1-3 分钟；可以点「取消」中止。");
  else if (document.querySelector("#generate-status")?.dataset.state === "loading") setGenerateStatus("idle");
  const cancel = document.querySelector('[data-action="cancel-generate"]');
  if (cancel) cancel.hidden = !on;
}

/** 真正调用生成服务 */
async function requestGeneration() {
  if (inflight) {
    // 静默 return 会表现成"按钮点了没反应"。这里必须说一句，并把控制台露出来
    showToast("上一次生成还没结束，等它完成或点「取消」。");
    revealConsole();
    return;
  }
  const input = collectGenerationInput();
  // 开始新一轮生成时取消上一份副本还没画完的配图，避免旧锁挡住新副本配图
  cancelIllustration();
  const controller = new AbortController();
  inflight = controller;
  const timer = window.setTimeout(() => controller.abort("timeout"), GENERATE_TIMEOUT_MS);
  setGenerating(true);
  // 窄屏上预览面板在表单下面约两屏：不滚过去，用户等一分钟什么都看不到
  revealPreview();

  try {
    const response = await fetch("/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
      signal: controller.signal,
    });

    // nginx 返回 502/504 时是 HTML，不是 JSON。先看 content-type，
    // 别把「服务正在重启」误报成「服务端返回了无法解析的内容」。
    const contentType = response.headers.get("content-type") || "";
    const data = contentType.includes("application/json") ? await response.json().catch(() => null) : null;

    if (!data) {
      const gateway = [502, 503, 504].includes(response.status);
      setGenerateStatus(
        "error",
        gateway
          ? `生成服务正在重启或上游中断（HTTP ${response.status}），本次没有扣额度，请稍后重试。`
          : `服务端返回了无法解析的内容（HTTP ${response.status}）。`
      );
      revealPreview();
      return;
    }

    if (!data.ok) {
      if (data.kind === "unconfigured") {
        serviceState = { ready: false, model: "" };
        reflectServiceState();
        runDemoGeneration(input, "服务端还没接入模型，已用预设样例拼了一份演示副本（未调用模型）。");
        return;
      }
      const state = data.kind === "timeout" ? "timeout" : data.kind === "malformed" || data.kind === "mirrored-rules" ? "malformed" : "error";
      setGenerateStatus(state, explainFailure(data));
      revealPreview();
      return;
    }

    currentRecord = data.record;
    // 换副本就作废旧 caseKey，避免把新内容画到旧副本的图位上
    currentCaseKey = null;
    updatePreview(data.record);
    pushHistory(data.record);
    setGenerateStatus(
      "success",
      data.attempts > 1 ? `生成完成（第 ${data.attempts} 次尝试通过），已存入历史。` : data.salvaged?.length ? `生成完成（自动修正 ${data.salvaged.length} 处结构问题），已存入历史。` : "生成完成，已存入历史。"
    );
    revealPreview();
    showContentWarnings(data.warnings);
    showToast("副本生成完成。");
    // 刷新一次服务端状态：额度会减一，侧栏数字要跟着动
    probeService().catch(() => {});

    // 先存再补配图。不 await，让文字先可读。
    // 游客同样走这条：服务端用游客身份落库，配额单独算。
    persistCase(data.record)
      .then((key) => {
        if (key) return illustrateCurrent();
        setArtProgress("副本保存未完成，配图未自动开始（可点「重新生成配图」）");
        return null;
      })
      .catch(() => {
        setArtProgress("副本保存未完成，配图未自动开始（可点「重新生成配图」）");
      });
  } catch (error) {
    if (error?.name === "AbortError" && error?.message === "timeout") setGenerateStatus("timeout", ERROR_TEXT.timeout);
    else if (error?.name === "AbortError") setGenerateStatus("idle", "已取消本次生成。");
    else if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setGenerateStatus("error", "网络已断开，检查一下连接再重试。");
      showOfflineBanner("生成中断：网络已断开");
    } else setGenerateStatus("error", ERROR_TEXT.network);
    revealPreview();
  } finally {
    window.clearTimeout(timer);
    inflight = null;
    setGenerating(false);
  }
}

/**
 * 把构造控制台滚进视口（仅窄屏）。
 *
 * 控制台现在挂在表单下面：手机上点完「开始生成」，它就在按钮下方，
 * 滚过去比滚到预览面板更符合"看过程"的意图。
 */
function revealConsole() {
  if (window.innerWidth >= 900) return;
  const box = document.querySelector("#build-console");
  if (!box || box.hidden) return;
  box.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

/**
 * 把预览面板滚进视口。
 *
 * 只在窄屏做：桌面端预览就在表单右边，跟着滚反而会打断正在看表单的人。
 * 一定要做是因为状态条（正在生成 / 失败原因）长在预览面板里 ——
 * 手机上它在表单下方约两屏，不滚过去用户等一分钟看不见任何反馈。
 */
function revealPreview() {
  if (window.innerWidth >= 900) return;
  const panel = document.querySelector("#case-preview");
  if (!panel) return;
  panel.scrollIntoView({ behavior: "smooth", block: "start" });
}

/* ── 演示模式：没有服务时用预设样例拼一份，并明确标注未调用模型 ── */

function runDemoGeneration(input, note) {
  const profile = genreProfiles[input.genre] || genreProfiles.horror;
  const base = profile.id === "horror"
    ? (records.find((record) => record.place === input.place) || records[0])
    : genrePreviewRecord(profile);
  const selectedRule =
    {
      记忆与身份: "登记册上的姓名不能替别人填写；看到陌生的旧称呼，先核对同行者的记录。",
      时间与因果: "报时再次响起时先翻值班簿，上面写的日期才是今天的真实日期。",
      空间与方向: "返回时沿着物资留下的痕迹走，不要相信路牌指向。",
      生态与生物: "一夜之间新长出的植物不可采摘，也不可踩过它们的根。",
      经济与交易: "签约前逐项核对数量，账簿不承认任何口头约定。",
      社会与制度: "所有集体决定必须留存原始名单，复写本会少掉一个人。",
      信仰与仪式: "仪式开始后不可补位，离席者的座位也不能由旁人代替。",
      认知与现实: "若两份现场记录互相矛盾，先都留着，不要急着合并。",
      武道等级差: "每次出招前先看对手肩部的蓄力变化，招式收势时再进入攻击范围。",
      异兽灾害: "警戒灯转为蓝色时沿高架通道撤离，不要穿过正在封闭的隔离门。",
      势力争夺: "交接行动记录前核对两份编号，缺号时暂缓签字。",
      资源配给: "领取药剂后先核对封签和批次，口头承诺不计入配给记录。",
      执法边界: "启用武力前先开启执法记录仪，画面会标出禁用区域。",
      秘境失控: "能量潮汐转弱时沿黄色标线返回入口，不要追逐浮空的碎片。",
      功法反噬: "每运转一周功法先核对石灯火色，火色未定不可接续下一周天。",
      宗门因果: "领取师门信物时核对旧印，未登记的信物不能带入内门。",
      灵脉枯竭: "灵泉停止涌水时离开阵眼，不要在枯竭期继续抽取灵气。",
      法器认主: "法器鸣响后先看护手上的旧刻痕，不要立刻滴血认主。",
      境界瓶颈: "突破时若三枚定息石不同步发亮，立即收功并记录先后顺序。",
      上古禁制: "阵眼每次转暗时先退到石兽影子之外，再移动玉简。",
    }[input.fear] || base.rules[0];

  const dimensionText = dimensionDescriptions[input.dimension] || dimensionDescriptions["现实层"];
  currentRecord = {
    ...base,
    genre: profile.id,
    id: `CASE-${String(100 + Math.floor(Math.random() * 800)).padStart(3, "0")}`,
    title: input.title || base.title,
    type: input.type,
    size: input.size,
    difficultyId: input.difficulty,
    difficulty: difficultyNameFor(profile.id, input.difficulty),
    style: input.style,
    image: profile.id === "horror" ? base.image : profile.image,
    dimension: input.dimension,
    fear: input.fear,
    task: input.task,
    label: `${input.size} · ${difficultyLabelsByGenre[profile.id]?.[input.difficulty] || input.difficulty} · ${input.style}`,
    intro: `${input.prompt ? `创作线索：${input.prompt}。` : ""}为${input.task}，主角进入${input.place}的${input.dimension}。${dimensionText} ${base.intro}`,
    mechanism: input.mechanism || `副本以“${input.fear}”为${profile.sourceLabel}；${dimensionMechanisms[input.dimension] || ""} ${base.mechanism}`,
    cost: input.cost || base.cost,
    rules: [selectedRule, ...base.rules.slice(1)],
    keyChoices: base.keyChoices || [],
    endings: base.endings || [],
    source: "demo",
  };
  updatePreview(currentRecord);
  setGenerateStatus("demo", note);
  showToast("演示副本已生成（未调用模型）。");
}

/* ── 历史与收藏：都是「当前浏览器内」保存 ── */

function readStore(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function writeStore(key, list) {
  try {
    localStorage.setItem(key, JSON.stringify(list));
    return true;
  } catch {
    showToast("浏览器本地存储已满或不可用，本次没有保存。");
    return false;
  }
}

function pushHistory(record) {
  const list = readStore(HISTORY_KEY).filter((item) => item.id !== record.id);
  list.unshift({ ...record, openedAt: new Date().toISOString() });
  writeStore(HISTORY_KEY, list.slice(0, HISTORY_LIMIT));
}

function readHistory() {
  return readStore(HISTORY_KEY);
}

function isSaved(id) {
  return readStore(SAVED_KEY).some((item) => item.id === id);
}

/** 收藏 / 取消收藏，返回操作后的收藏状态 */
function toggleFavourite(record) {
  const list = readStore(SAVED_KEY);
  const index = list.findIndex((item) => item.id === record.id);
  if (index >= 0) {
    list.splice(index, 1);
    writeStore(SAVED_KEY, list);
    showToast("已取消收藏。");
    return false;
  }
  list.unshift(record);
  writeStore(SAVED_KEY, list.slice(0, 50));
  showToast("已收藏到此浏览器的本地档案库。");
  return true;
}

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("is-visible");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove("is-visible"), 2600);
}

function heading(kicker, title, description, side = "") {
  return `<header class="page-heading"><div><p class="eyebrow"><span class="eyebrow-rule"></span>${kicker}</p><h1>${title}</h1><p class="page-description">${description}</p></div>${side ? `<div class="heading-side">${side}</div>` : ""}</header>`;
}

function optionCard(group, value, glyph, selected) {
  const pressed = Array.isArray(selected) ? selected.includes(value) : selected === value;
  return `<button class="scenario-card" type="button" data-group="${group}" data-value="${esc(value)}" aria-pressed="${pressed}"><span class="choice-icon">${icon(glyph)}</span><strong>${esc(value)}</strong></button>`;
}

function optionChip(group, value, selected) {
  return `<button class="choice-chip" type="button" data-group="${group}" data-value="${esc(value)}" aria-pressed="${selected === value}">${esc(value)}</button>`;
}

function quickChoiceCard(label, id, group, glyph, options, selected, optionLabels = {}) {
  const chosen = Array.isArray(selected) ? selected[0] : selected;
  return `<label class="quick-choice-card"><span class="quick-card-icon">${icon(glyph)}</span><span class="quick-card-label">${esc(label)}</span><span class="select-wrap"><select class="select-control" id="${id}" data-group="${group}">${options.map((option) => `<option value="${esc(option)}" ${option === chosen ? "selected" : ""}>${esc(optionLabels[option] || option)}</option>`).join("")}</select></span></label>`;
}

/** 关键选择列表：选择 vs 后果，两列对照，便于判断取舍 */
function choicesMarkup(choices = []) {
  if (!choices.length) return "";
  return `<section class="preview-features choices-section"><div class="features-heading"><h3>关键选择</h3><small>CROSSROADS / 0${choices.length}</small></div>
    ${choices
      .map(
        (item, index) => `<div class="choice-row"><span class="choice-mark">0${index + 1}</span><div><strong>${esc(item.choice)}</strong><p>${esc(item.consequence)}</p></div></div>`
      )
      .join("")}
  </section>`;
}

/** 结局列表：名字 + 条件 + 描写 */
function endingsMarkup(endings = []) {
  if (!endings.length) return "";
  return `<section class="ending-block"><div class="subhead-row"><h3>结局分支</h3><small>ENDINGS / 0${endings.length}</small></div>
    <div class="ending-list">
      ${endings
        .map(
          (item, index) => `<article class="ending-card"><header><span class="ending-index">END ${String(index + 1).padStart(2, "0")}</span><h4>${esc(item.title)}</h4></header><p class="ending-condition"><span>达成条件</span>${esc(item.condition)}</p><p class="ending-text">${esc(item.text || "")}</p></article>`
        )
        .join("")}
    </div>
  </section>`;
}

/**
 * 配图槽位。
 *
 * 图片是逐张异步生成的（上游一张 30 秒量级，串行要几分钟），
 * 所以先摆好占位，谁先回来谁先填。占位本身也有信息：
 * 玩家知道"这里会有一张场景图"，而不是内容突然多出来一块。
 */
/**
 * 单张图的"重画"按钮。
 *
 * 之前只能"重新生成配图"把 4 张全重画 —— 一张不满意要付 4 张的额度和时间。
 */
function redoButton(target) {
  if (!account.images) return "";
  return `<button class="art-redo" type="button" data-redo="${esc(target)}" title="只重画这一张">${icon("refresh")}重画</button>`;
}

function artMarkup(record) {
  const entities = Array.isArray(record.entities) ? record.entities : [];
  // 不再要求登录：未登录会拿到一个游客身份（服务端按浏览器隔离），
  // 把配图卡在登录后面等于让"完整副本"先用不了。
  const enabled = account.images;
  const reason = enabled ? "" : "服务端未配置生图通道";

  const sceneSlot = `<figure class="art-slot art-scene" data-art-target="scene">
      <div class="art-frame"><span class="art-placeholder">${icon("eye")}<em>场景图</em></span><img alt="${esc(record.place || "副本")}场景图" hidden /></div>
      ${redoButton("scene")}
    </figure>`;

  const entitySlots = entities
    .map(
      (entity, index) => `<figure class="art-slot art-entity" data-art-target="entity-${index}">
        <div class="art-frame"><span class="art-placeholder">${icon("seed")}<em>${esc(entity.name || "实体")}</em></span><img alt="${esc(entity.name || "实体")}" hidden /></div>
        ${redoButton(`entity-${index}`)}
      </figure>`
    )
    .join("");

  return `<section class="art-block" id="art-block" data-arts="${enabled ? "on" : "off"}">
    <div class="features-heading"><h3>副本配图</h3><small>ILLUSTRATION${enabled ? "" : " · 未启用"}</small></div>
    ${reason ? `<p class="art-reason">${esc(reason)}</p>` : ""}
    <div class="art-grid">${sceneSlot}${entitySlots}</div>
    <div class="art-actions">${
      enabled
        ? `<button class="plain-button" type="button" data-action="illustrate">${icon("refresh")}重新生成配图</button>`
        : ""
    }<button class="plain-button" type="button" data-action="download-html">${icon("file")}导出图文档案</button><button class="plain-button" type="button" data-action="creator-studio">${icon("book")}创作输出</button><span class="art-progress" id="art-progress"></span></div>
  </section>`;
}

function entitiesMarkup(entities = [], genre = "horror") {
  if (!entities.length) return "";
  const heading = genre === "urban_martial" ? "关键人物与强敌" : genre === "cultivation" ? "关键人物与灵物" : "诡异实体";
  return `<section class="preview-features entity-section"><div class="features-heading"><h3>${heading}</h3><small>ENTITIES / 0${entities.length}</small></div>
    ${entities
      .map(
        (entity, index) => `<div class="entity-row"><span class="feature-mark">0${index + 1}</span><div><strong>${esc(entity.name)}</strong>
          ${entity.form ? `<p><span class="entity-key">形态</span>${esc(entity.form)}</p>` : ""}
          ${entity.behavior ? `<p><span class="entity-key">行为</span>${esc(entity.behavior)}</p>` : ""}
          ${entity.tell ? `<p><span class="entity-key">破绽</span>${esc(entity.tell)}</p>` : ""}</div></div>`
      )
      .join("")}
  </section>`;
}

/**
 * 分享页的配图区：只读，没有"重画"按钮。
 * 图片 URL 走 /api/shared/<token>/art/<target>，token 就是凭证。
 */
function shareArtMarkup(art = [], record) {
  if (!art.length) return "";
  const scene = art.find((a) => a.target === "scene");
  const entities = art.filter((a) => a.target !== "scene");
  return `<section class="art-block" id="art-block" data-arts="on">
    <div class="features-heading"><h3>副本配图</h3><small>ILLUSTRATION</small></div>
    <div class="art-grid">
      ${scene ? `<figure class="art-slot art-scene"><div class="art-frame"><img src="${esc(scene.url)}" alt="${esc(record.place || "副本")}场景图" /></div></figure>` : ""}
      ${entities
        .map(
          (item) => `<figure class="art-slot art-entity"><div class="art-frame"><img src="${esc(item.url)}" alt="${esc(item.kind || "实体")}" /></div></figure>`
        )
        .join("")}
    </div>
  </section>`;
}

/**
 * 预览封面用哪张图。
 *
 * 内置样例副本带 record.image；模型生成的副本没有这个字段，
 * 直接取 record.image 会拼出 src="undefined"（浏览器会当成 /undefined 去请求，变成破图）。
 * 分享页更明显：它是别人点进来的第一屏。
 */
const DEFAULT_COVER = "/assets/covers/clocktower.webp";
function coverImageOf(record, art = [], share = false) {
  if (share) {
    const scene = art.find((a) => a && a.target === "scene" && a.url);
    return scene?.url || DEFAULT_COVER;
  }
  if (record?.image) return record.image;
  const scene = art.find((a) => a && a.target === "scene" && a.url);
  return scene?.url || DEFAULT_COVER;
}

function previewMarkup(record = currentRecord, options = {}) {
  // share 模式：只读展示，去掉生成状态、配图操作、收藏/分享按钮
  const share = Boolean(options.share);
  const saved = !share && isSaved(record.id);
  const art = share ? shareArtMarkup(options.art || [], record) : artMarkup(record);
  const perspective = share ? "player" : previewPerspective;
  return `<article class="preview-panel${share ? " is-shared" : ""}" id="case-preview" data-perspective="${perspective}">
    <div class="preview-toolbar">
      <div class="preview-toolbar-label"><strong>${share ? "共享副本" : "副本预览"}</strong><span class="mini-divider"></span><span id="draft-label">${share ? `由 ${esc(options.ownerName || "匿名")} 分享` : `当前样例 · ${esc(record.id)}`}</span></div>
      <div class="perspective-switch" role="group" aria-label="切换视角">
        <button class="perspective-btn ${perspective === "player" ? "is-active" : ""}" type="button" data-set-perspective="player" title="隐藏真相与弱点，仅看玩家可观察信息">玩家探索</button>
        <button class="perspective-btn ${perspective === "creator" ? "is-active" : ""}" type="button" data-set-perspective="creator" title="查看完整机制、真相、实体破绽与质量审查">创作者档案</button>
      </div>
      ${share ? `<a class="preview-refresh" href="/">${icon("seed")}我也要做一个</a>` : `<button class="preview-refresh" type="button" data-action="next-case">${icon("refresh")}换一批</button>`}
    </div>
    ${share ? "" : `<div class="content-warnings" id="content-warnings" hidden></div>`}
    ${
      share
        ? ""
        : `<div class="generate-status" id="generate-status" data-state="idle" role="status" aria-live="polite" hidden>
      <span class="status-dot" aria-hidden="true"></span>
      <p class="status-text"></p>
      <button class="status-action" type="button" data-action="retry-generate" hidden>重试</button>
      <button class="status-action quiet" type="button" data-action="cancel-generate" hidden>取消</button>
    </div>`
    }
    <p class="demo-banner" id="demo-banner" ${share || serviceState.ready !== false ? "hidden" : ""}>${share || serviceState.ready !== false ? "" : `${icon("lock")}演示模式：当前使用预设样例，不会调用模型。`}</p>
    <div class="case-cover" id="case-cover"><img id="case-image" src="${esc(coverImageOf(record, options.art || [], share))}" alt="${esc(record.place)}场景" /><div class="cover-vignette"></div><div class="cover-caption"><div><p id="case-place">${esc(record.place)} / ${esc(record.label)}</p><h2 id="case-title">${esc(record.title)}</h2></div><span class="archive-stamp" id="case-stamp">${genreProfiles[record.genre]?.name === "都市高武" ? "武道" : genreProfiles[record.genre]?.name === "修仙玄幻" ? "修行" : "异闻"}<br />存档</span></div></div>
    <div class="preview-body">
      <div class="case-meta-row"><div class="case-tags"><span class="tag wine" id="case-genre">${esc(genreProfiles[record.genre]?.name || "恐怖怪谈")}</span><span class="tag wine" id="case-type">${esc(record.type)}</span><span class="tag" id="case-size">${esc(record.size)}</span><span class="tag" id="case-level">${esc(difficultyDisplayLabel(record))}</span><span class="tag" id="case-style">${esc(record.style)}</span><span class="tag dimension" id="case-dimension">${esc(record.dimension || "现实层")}</span></div><span class="case-id" id="case-id">${esc(record.id)} / REV.01</span></div>
      <p class="preview-task"><span>进入目标</span><strong id="case-task">${esc(record.task)}</strong></p>
      <p class="preview-story" id="case-intro">${esc(record.intro)}</p>
      <div id="case-art">${art}</div>
      <section class="player-brief-panel" id="player-brief-panel" aria-label="玩家探索入场须知">
        <div class="features-heading"><h3>玩家探索视图 · 公开入场须知</h3><small>SPOILER-FREE</small></div>
        <p class="player-brief-note">已自动隐藏事件真相、底层机制、实体破绽与结局剧透。点击下方「试玩」即可开始推理探索。</p>
        <ol class="rule-list" id="player-rule-list">${(record.rules || []).map((rule, index) => `<li><span class="rule-index">0${index + 1}</span><span class="rule-text">${esc(rule)}</span><span class="rule-marker">●</span></li>`).join("")}</ol>
      </section>
      ${share ? "" : `<section class="v2-tools-block" id="case-v2-block">
        <div class="v2-tools-bar">
          <button class="plain-button" type="button" data-action="run-audit">${icon("pulse")}质量审查 & 4 角色模拟通关</button>
          <button class="plain-button" type="button" data-action="toggle-v2">${icon("layers")}V2 节点图编辑器（地图 / 时间线 / 线索链）</button>
          <button class="plain-button" type="button" data-action="toggle-regen">${icon("refresh")}AI 局部重生成</button>
        </div>
        <div id="case-audit-output" hidden></div>
        <div id="case-v2-output" hidden></div>
        <div id="case-regen-output" hidden></div>
      </section>
      <div class="preview-collection" id="case-collection" hidden></div>
      <div class="series-chain" id="series-chain" hidden></div>`}
      <section class="preview-features"><div class="features-heading"><h3>副本特色</h3><small>CASE SIGNALS</small></div><div class="feature-row"><span class="feature-mark">01</span><div><strong id="case-source">${record.genre && record.genre !== "horror" ? "题材核心" : "异常机制"} · ${esc(record.fear)}</strong><p id="case-mechanism">${esc(record.mechanism)}</p></div></div><div class="feature-row"><span class="feature-mark">02</span><div><strong id="case-truth-label">${record.genre && record.genre !== "horror" ? "事件真相" : "隐藏真相"}</strong><p id="case-truth">${esc(record.truth)}</p></div></div></section>
      <div id="case-entities">${entitiesMarkup(record.entities, record.genre)}</div>
      <div id="case-choices">${choicesMarkup(record.keyChoices)}</div>
      <div class="share-bar" id="share-bar" hidden>
        <input class="control" id="share-link" readonly aria-label="分享链接" />
        <label class="share-days">有效期
          <select id="share-days">
            <option value="7">7 天</option>
            <option value="30" selected>30 天</option>
            <option value="90">90 天</option>
            <option value="0">永久</option>
          </select>
        </label>
        <button class="plain-button" type="button" data-action="copy-share">${icon("copy")}复制</button>
        <button class="plain-button" type="button" data-action="revoke-share">取消分享</button>
      </div>
      <div class="preview-actions">${
        share
          ? `<button class="button-primary" type="button" data-action="play">${icon("pulse")}试玩这份副本</button><a class="plain-button" href="/">${icon("seed")}我也要做一个</a><span class="shared-note">只读分享 · 由 ${esc(options.ownerName || "匿名")} 创建${options.popularity?.plays ? ` · 已被玩 ${options.popularity.plays} 次` : ""}</span>`
          : `<button class="plain-button" type="button" data-action="play">${icon("pulse")}试玩</button><button class="plain-button" type="button" data-action="toggle-details">${icon("file")}查看详情</button><button class="plain-button" type="button" data-action="edit">${icon("book")}编辑</button><button class="button-secondary" type="button" data-action="save" aria-pressed="${saved}">${icon("bookmark")}${saved ? "已收藏" : "收藏副本"}</button><button class="plain-button" type="button" data-action="share">${icon("link")}分享链接</button><button class="plain-button" type="button" data-action="copy">${icon("file")}复制档案</button><button class="plain-button" type="button" data-action="download">${icon("file")}导出文件</button><button class="plain-button" type="button" data-action="series">${icon("seed")}续写系列</button>`
      }</div>
      <details class="archive-detail"><summary>规则档案 · 结局与副本遗产</summary><section class="rule-block" aria-labelledby="rules-title"><div class="subhead-row"><h3 id="rules-title">入场须知</h3><small>RULES / 0${record.rules.length}</small></div><ol class="rule-list" id="rule-list">${record.rules.map((rule, index) => `<li><span class="rule-index">0${index + 1}</span><span class="rule-text">${esc(rule)}</span><span class="rule-marker">●</span></li>`).join("")}</ol></section><div id="case-endings">${endingsMarkup(record.endings)}</div><div class="preview-bottom"><div class="file-block"><h3>副本遗产</h3><p id="case-reward">${esc(record.reward)}</p></div><div class="file-block"><h3>副本代价</h3><p id="case-cost">${esc(record.cost)}</p></div></div></details>
    </div>
  </article>`;
}

/** 构造过程控制台的骨架。放在左侧表单下面，正好填掉那块空白。 */
function buildConsoleMarkup() {
  return `<section class="build-console" id="build-console" hidden aria-label="构造过程">
    <header class="console-head">
      <span class="console-title"><i class="console-caret" aria-hidden="true">▍</i>构造过程</span>
      <span class="console-stages" id="console-stages"></span>
      <span class="console-meta"><span class="console-note" title="思考语言由模型自身决定，不是可以强制切换的">思考语言随模型</span><span id="console-timer">0.0s</span><button class="console-toggle" type="button" data-action="toggle-console" aria-expanded="true">收起</button></span>
    </header>
    <pre class="console-body" id="console-body" tabindex="0" aria-live="polite"></pre>
  </section>`;
}

function workbenchView() {
  const genre = genreProfiles[currentSettings.genre] || genreProfiles.horror;
  const dimensions = genre.dimensions;
  return `<div class="workspace-grid">
    <div class="builder-column">
      <form class="builder-panel" id="generator-form">
      <div class="series-banner" id="series-banner" hidden></div>
      <div class="panel-heading"><div><h2>生成新副本</h2><p>先选题材，再设定世界维度、挑战强度与行动目标。</p></div><span class="step-number">CREATE / 01</span></div>
      <div class="prompt-row"><input class="control" id="description-input" maxlength="220" placeholder="补充设定灵感（如：废弃医院、武道学院、上古洞府）" /><button class="random-button" type="button" data-action="random">${icon("dice")}随机</button></div>
      <div class="param-lock-row" role="group" aria-label="锁定参数">
        <span class="param-lock-label">随机时保留：</span>
        <button class="lock-chip ${lockedParams.has("dimension") ? "is-locked" : ""}" type="button" data-lock-param="dimension" aria-pressed="${lockedParams.has("dimension")}">${lockedParams.has("dimension") ? "已锁维度" : "锁维度"}</button>
        <button class="lock-chip ${lockedParams.has("style") ? "is-locked" : ""}" type="button" data-lock-param="style" aria-pressed="${lockedParams.has("style")}">${lockedParams.has("style") ? "已锁风格" : "锁风格"}</button>
        <button class="lock-chip ${lockedParams.has("type") ? "is-locked" : ""}" type="button" data-lock-param="type" aria-pressed="${lockedParams.has("type")}">${lockedParams.has("type") ? "已锁类型" : "锁类型"}</button>
      </div>
      ${genreCardMarkup(currentSettings.genre)}
      <div class="dimension-setting"><div class="dimension-setting-copy"><label class="field-label" for="dimension-select">世界维度</label><small class="dimension-note" id="dimension-description">${esc(dimensionDescriptions[currentSettings.dimension] || "这处世界层级会改变空间规律、线索形式与离开方式。")}</small></div><div class="select-wrap"><select class="select-control" id="dimension-select" data-group="dimension">${dimensions.map((dimension) => `<option ${dimension === currentSettings.dimension ? "selected" : ""}>${esc(dimension)}</option>`).join("")}</select></div></div>
      <details class="advanced-options"><summary>${icon("pulse")}高级选项（可选）</summary>
        <div class="advanced-grid">
          <div class="field-block"><label class="field-label" for="place-select">副本地点</label><div class="select-wrap"><select class="select-control" id="place-select">${genre.places.map((place) => `<option ${place === currentSettings.place ? "selected" : ""}>${esc(place)}</option>`).join("")}</select></div></div>
          <div class="field-block"><label class="field-label" for="source-select">${esc(genre.sourceLabel)}</label><div class="select-wrap"><select class="select-control" id="source-select">${genre.sources.map((fear) => `<option ${fear === currentSettings.fear ? "selected" : ""}>${esc(fear)}</option>`).join("")}</select></div></div>
          <div class="field-block"><label class="field-label" for="goal-select">进入目标</label><div class="select-wrap"><select class="select-control" id="goal-select">${genre.tasks.map((task) => `<option ${task === currentSettings.task ? "selected" : ""}>${esc(task)}</option>`).join("")}</select></div></div>
          <div class="field-block"><label class="field-label" for="title-input">自定义标题</label><input class="control" id="title-input" maxlength="40" placeholder="留空则自动生成" /></div>
          <div class="field-block"><label class="field-label" for="mechanism-input">核心运行机制</label><textarea class="textarea-control" id="mechanism-input" maxlength="180" placeholder="描述世界规律、力量机制或异常如何运转"></textarea></div>
          <div class="field-block"><label class="field-label" for="cost-input">副本代价</label><input class="control" id="cost-input" maxlength="80" placeholder="离开时要付出什么" /></div>
        </div>
      </details>
      <div class="quick-settings">
        ${quickChoiceCard("副本类型", "quick-type", "type", "eye", genre.types, currentSettings.type)}
        ${quickChoiceCard("副本规模", "quick-size", "size", "layers", caseSizes, currentSettings.size)}
        ${quickChoiceCard("挑战强度", "quick-level", "level", "pulse", difficultyKeys, currentSettings.level, difficultyLabelsByGenre[genre.id])}
        ${quickChoiceCard("表现风格", "quick-style", "style", genre.icon, genre.styles, currentSettings.style)}
      </div>
      <p class="difficulty-shape" id="difficulty-shape">${esc(difficultyShapeText(currentSettings.level))}</p>
      <div class="form-actions"><button class="button-primary" id="generate-button" type="submit">${icon("seed")}开始生成</button><p class="form-footnote">${icon("lock")}静态演示 · 使用预设样例</p></div>
    </form>
    ${buildConsoleMarkup()}
    ${dailyBannerMarkup()}
    <section class="recent-section" aria-label="热门推荐">
      <div class="recent-heading"><div><p class="eyebrow"><span class="eyebrow-rule"></span>POPULAR CASES</p><h2>热门推荐</h2></div><button class="small-link" type="button" data-nav="cases">进入我的副本</button></div>
      <div class="recent-grid">${records.slice(1).map((record) => `<button class="recent-card" type="button" data-select-record="${esc(record.id)}"><span class="recent-image"><img src="${record.image}" alt="" loading="lazy" /></span><span class="recent-copy"><small>${esc(record.type)}　${esc(record.difficulty)}</small><strong>${esc(record.title)}</strong><span>${esc(record.place)} · ${esc(record.size)}</span></span></button>`).join("")}</div>
    </section>
    </div>
    ${previewMarkup(currentRecord)}
  </div>`;
}

/**
 * 档案库的数据来源，按优先级去重：
 *   1. 收藏（用户主动存）       → 当前浏览器内保存
 *   2. 历史（每次生成自动记）   → 当前浏览器内保存
 *   3. 预设样例                 → 随页面发布，所有人一样
 * 三者用 id 去重，避免同一个副本出现两次。
 */
function libraryRecords() {
  const saved = readStore(SAVED_KEY);
  const history = readHistory();
  const seen = new Set();
  const rows = [];

  const push = (record, kind, extra = {}) => {
    if (!record?.id || seen.has(record.id)) return;
    seen.add(record.id);
    rows.push({ record, kind, ...extra });
  };

  // 云端副本排最前：登录后这才是"我的档案"的主体
  cloudCases.forEach((record) => push(record, "cloud", { caseKey: record.caseKey }));
  saved.forEach((record) => push(record, "saved"));
  history.forEach((record) => push(record, "history"));
  records.forEach((record) => push(record, "preset"));
  return rows;
}

function casebookView() {
  const rows = libraryRecords();
  const savedCount = rows.filter((row) => row.kind === "saved").length;
  const historyCount = rows.filter((row) => row.kind === "history").length;
  const cloudCount = rows.filter((row) => row.kind === "cloud").length;
  const side = `<div class="library-tools"><label class="search-field"><span class="visually-hidden">搜索档案</span>${icon("search")}<input id="case-search" type="search" placeholder="搜索地点、机制或标题" /></label><button class="plain-button" type="button" data-nav="workbench">${icon("plus")}新建档案</button></div>`;
  const kindLabel = { cloud: "云端", saved: "已收藏", history: "生成历史", preset: "预设样例" };
  const kindNote = {
    cloud: `账号档案${isLoggedIn() ? ` · ${esc(account.user.username)}` : ""}`,
    saved: "保存在此浏览器",
    history: "保存在此浏览器",
    preset: "随页面发布",
  };
  const notice = isLoggedIn()
    ? `云端副本 ${cloudCount} 份（按账号隔离，只有你能看到）· 本机收藏 ${savedCount} 份 · 本机历史 ${historyCount} 份`
    : `收藏 ${savedCount} 份 · 生成历史 ${historyCount} 份 · 均只存在于当前浏览器。登录后可保存到账号、跨设备可见。`;

  return `${heading("COLLECTION · 02", "副本档案库", isLoggedIn() ? "云端副本按账号隔离保存；本机的收藏与历史仍留在浏览器里。" : "每一次调查都留下痕迹。收藏与生成历史保存在当前浏览器内，换设备或清缓存后不会同步。", side)}
    <p class="library-notice">${icon("lock")}${notice}${isLoggedIn() ? "" : `　<a class="inline-link" href="#account" data-nav="account">去登录</a>`}</p>
    <div class="library-filters" role="group" aria-label="视图与题材筛选">
      <button class="choice-chip ${casebookTab === "cases" ? "is-active" : ""}" type="button" data-casebook-tab="cases">副本档案库 (${rows.length})</button>
      <button class="choice-chip ${casebookTab === "vault" ? "is-active" : ""}" type="button" data-casebook-tab="vault">世界观资产库（跨副本继承）</button>
      ${casebookTab === "cases" ? `<span class="mini-divider"></span>
      <button class="choice-chip is-active" type="button" data-filter-genre="all" aria-pressed="true">全部题材</button>
      <button class="choice-chip" type="button" data-filter-genre="horror" aria-pressed="false">恐怖怪谈</button>
      <button class="choice-chip" type="button" data-filter-genre="urban_martial" aria-pressed="false">都市高武</button>
      <button class="choice-chip" type="button" data-filter-genre="cultivation" aria-pressed="false">修仙玄幻</button>` : ""}
    </div>
    ${casebookTab === "vault" ? `<section class="vault-shell" id="world-vault-host"><p class="playbook-loading">正在整理世界观资产…</p></section>` : ""}
    <div class="case-grid" id="case-grid" ${casebookTab === "vault" ? "hidden" : ""}>${rows
      .map(
        ({ record, kind, caseKey }) =>
          `<article class="library-card" data-kind="${kind}" data-genre="${esc(record.genre || "horror")}" data-case-key="${esc(caseKey || "")}" data-search="${esc([record.title, record.place, record.dimension, record.fear, record.mechanism, record.task, genreProfiles[record.genre]?.name || "恐怖怪谈"].join(" ").toLowerCase())}"><div class="library-image"><img src="${esc(record.sceneUrl || record.image)}" alt="${esc(record.place)}场景" loading="lazy" /><span class="tag ${kind === "preset" ? "" : "wine"}">${esc(genreProfiles[record.genre]?.name || "恐怖怪谈")} · ${esc(record.place)} · ${kindLabel[kind]}</span></div><div class="library-content"><small class="case-id">${esc(record.id)} / RECORD</small><h2>${esc(record.title)}</h2><p>${esc(record.intro)}</p><div class="library-card-foot"><small>${kindNote[kind]} · ${esc(difficultyDisplayLabel(record))}</small><span class="library-actions"><button class="small-link play-quick" type="button" data-quick-play="${esc(record.id)}">试玩</button><button class="small-link" type="button" data-open="${esc(record.id)}">打开档案</button>${kind === "cloud" ? `<button class="small-link danger" type="button" data-delete-case="${esc(caseKey)}">删除</button>` : ""}</span></div></div></article>`
      )
      .join("")}</div><div class="empty-search" id="empty-search">没有找到匹配的档案。试试其他标题、题材或关键词。</div>`;
}

const indexEntries = [
  ["时间与因果", "pulse", "事件按固定间隔重置，收益会在未来某个时刻产生回声。", "用生产记录和账本，追踪被挪走的那一段时间。", { genre: "horror", dimension: "时间夹层", style: "中式恐怖", fear: "时间与因果", place: "旧钟楼" }],
  ["记忆与身份", "file", "人物逐渐忘记事实、关系，或开始拥有彼此矛盾的身份。", "把证据留在人物之外：旧物、照片、签名和习惯。", { genre: "horror", dimension: "梦境层", style: "日式怪谈", fear: "记忆与身份", place: "旧校区" }],
  ["空间与方向", "layers", "路线、边界与地图彼此不一致，熟悉的房间也可能增加。", "观察物资流向与地形变化，寻找稳定的参照物。", { genre: "horror", dimension: "镜像层", style: "无限流", fear: "空间与方向", place: "无尽回廊" }],
  ["生态与生物", "seed", "土壤、植物、动物与天气组成一套持续变化的异常循环。", "找出生态依赖关系，判断谁在维持平衡。", { genre: "horror", dimension: "异界层", style: "克苏鲁", fear: "生态与生物", place: "荒废温室" }],
  ["经济与交易", "market", "商品交换会改变记忆、身份或参与者未来的经历。", "核对每一份账目，找到交易价格背后的真实成本。", { genre: "horror", dimension: "规则层", style: "中式恐怖", fear: "经济与交易", place: "午夜鬼市" }],
  ["社会与制度", "book", "所有人都在遵守一套荒诞却自洽的共同制度。", "先弄清利益如何分配，再决定是维持还是打破秩序。", { genre: "horror", dimension: "规则层", style: "无限流", fear: "社会与制度", place: "封闭社区" }],
  ["信仰与仪式", "moon", "仪式既是当地人的日常，也可能是异常得以延续的条件。", "分辨仪式的象征含义与它实际改变的东西。", { genre: "horror", dimension: "现实层", style: "中式恐怖", fear: "信仰与仪式", place: "红灯老宅" }],
  ["认知与现实", "eye", "同一处现场被不同的人描述成互不相容的版本。", "寻找多个叙述之间仍然稳定的共同细节。", { genre: "horror", dimension: "镜像层", style: "克苏鲁", fear: "认知与现实", place: "雾中医院" }],
  ["武道试炼与气血压制", "pulse", "高压实战考核叠加气血阈值规则，越界强冲会引发经脉反噬。", "观察对手起手势与场域刻度，卡在临界点前完成破局。", { genre: "urban_martial", dimension: "武道秘境", style: "热血竞技", fear: "气血与极限压迫", place: "第七号训练场" }],
  ["都市暗战与异能契约", "layers", "表面是现代都市日常，暗处由武馆、财团与黑市契约维持秩序。", "从交易凭证与监控死角入手，利用势力制衡换取出路。", { genre: "urban_martial", dimension: "现代都市", style: "城市暗战", fear: "组织势力博弈", place: "霓虹地下交易场" }],
  ["宗门试炼与心魔因果", "moon", "功法运转与门规戒律紧扣因果，一步贪功便会引动心魔反噬。", "先辨明师门规矩与灵气脉络，再决定顺势破境还是藏锋守拙。", { genre: "cultivation", dimension: "宗门洞天", style: "古典仙侠", fear: "心魔与大道因果", place: "云海试剑台" }],
  ["上古遗境与阵法残篇", "seed", "残破古阵仍在按上古节律运转，灵脉潮汐决定生门与死门。", "对照碑文残缺与器物共鸣，避开杀阵锋芒夺取传承。", { genre: "cultivation", dimension: "上古遗境", style: "东方玄幻", fear: "灵脉异变与古阵", place: "断碑古遗迹" }],
];

function rulesView() {
  const genreBadge = { horror: "恐怖怪谈", urban_martial: "都市高武", cultivation: "修仙玄幻" };
  return `${heading("INDEX · 03", "副本图鉴与灵感库", "挑一条感兴趣的机制，一键带入工作台预填题材、维度与风格，直接生成新副本。", `<div class="record-count"><small>机制分类</small><strong>${String(indexEntries.length).padStart(2, "0")} / INDEX</strong></div>`)}
    <div class="index-grid">${indexEntries.map(([name, glyph, desc, example, preset], index) => `<article class="index-card"><div class="index-card-top"><span class="index-glyph">${icon(glyph)}</span><code>${String(index + 1).padStart(2, "0")} · ${genreBadge[preset.genre] || "通用"}</code></div><h2>${name}</h2><p>${desc}</p><span class="index-example">${example}</span><div class="index-card-foot"><button class="small-link use-mechanism" type="button" data-use-index="${index}">用此机制生成 →</button></div></article>`).join("")}</div>
    <section class="matrix-band"><div><h2>差异化组合</h2><p>搭配场景、任务与题材核心，避开重复路径。</p></div><div class="matrix-chips"><span>恐怖怪谈：现实 / 镜像 / 梦境 / 规则</span><span>都市高武：现代都市 / 武道秘境</span><span>修仙玄幻：凡俗界 / 宗门洞天 / 上古遗境</span><span>叙事：账本 / 契约 / 碑文 / 试炼</span></div></section>`;
}

function guideView() {
  const steps = [
    ["01", "异常世界观", "这个地方发生了什么不符合常理的现象？让异常有范围、规律和可观察的迹象。"],
    ["02", "普通生活目标", "主角为什么来到这里？找种子、修设施、雇工匠，都能让人自然进入异常。"],
    ["03", "地方运行规则", "居民如何生活，资源如何流通，他们相信什么？当地人的日常越可信，异样越清晰。"],
    ["04", "规则与运行机制", "什么能做，什么不能做？行动会造成什么变化？线索应允许推理，而非只靠猜测。"],
    ["05", "隐藏真相与选择", "真相解释现象，也留下新的疑问。让完成目标需要付出某种可感知的代价。"],
    ["06", "副本遗产", "资源、技术、人物、知识或异常都可能被带回基地，并持续影响之后的故事。"],
  ];
  return `${heading("FIELD GUIDE · 04", "副本设计手册", "好副本不是角色、地点和规则的拼盘，而是一套能运行的世界机制。让行动目标牵出冲突，再让每次收获留下余波。", `<div class="record-count"><small>设计框架</small><strong>06 / PARTS</strong></div>`)}
    <div class="guide-layout"><section class="guide-main"><p class="eyebrow"><span class="eyebrow-rule"></span>THE CASE STRUCTURE</p><h2>一份副本，六个相互咬合的部分</h2><p class="guide-intro">副本生成前先核对每一项：异常如何发生、人物如何生活、主角如何行动，以及代价将怎样回到主世界。</p><div class="design-steps">${steps.map(([number, title, text]) => `<article class="design-step"><span class="design-step-num">${number}</span><div><h3>${title}</h3><p>${text}</p></div></article>`).join("")}</div></section>
    <aside class="guide-aside"><p class="guide-aside-label">DESIGN PRINCIPLES</p><div class="principle"><strong>恐怖要有运行逻辑</strong><p>异常的行为规律、影响范围与后果应彼此一致。不要为了吓人随意改写规则。</p></div><div class="principle"><strong>发展必须带来代价</strong><p>基地得到资源、技术和人口的同时，也可能接纳污染、契约或未完成的因果。</p></div><div class="principle"><strong>留下一部分未知</strong><p>解释现象不等于解释世界。让线索闭合，让源头仍有可以追问的地方。</p></div><blockquote class="guide-quote">在连土地、粮食、时间和记忆都不可信的世界里，人能不能重新建立家园？</blockquote></aside></div>`;
}

function modelView() {
  const live = serviceState.ready === true;
  const statusText = serviceState.ready === null ? "检测中" : live ? "已接入" : "演示模式";
  const tagClass = live ? "tag wine" : "tag";
  const stateTitle = live ? "生成服务已接入" : "当前是演示模式，生成服务未配置";
  const stateBody = live
    ? `工作台会真实调用服务端 /api/generate，由服务端使用环境变量里的密钥请求模型 <strong>${esc(serviceState.model || "已配置")}</strong>。浏览器从头到尾拿不到密钥。`
    : "工作台中的「开始生成」会回退到预设样例，不会调用任何模型。要接入真实生成，在服务器上配置 LLM_KEY / LLM_BASE_URL / LLM_MODEL 后重启服务。";

  return `${heading("CONNECTION · 05", "模型配置", "模型请求由服务端代理，密钥只存在服务器环境变量里，不进入浏览器、不进入仓库。", `<div class="record-count"><small>当前状态</small><strong>${statusText}</strong></div>`)}
    <div class="settings-grid"><section class="settings-card"><div class="settings-card-head"><h2>生成服务</h2><span class="${tagClass}">${live ? "已接入模型" : "前端演示"}</span></div><div class="settings-card-body"><div class="connection-state"><span class="state-glyph">${icon("pulse")}</span><div><strong>${stateTitle}</strong><p>${stateBody}</p></div></div><form class="settings-form" id="settings-form"><div class="field-block"><label class="field-label" for="provider-select">接口类型</label><div class="select-wrap"><select class="select-control" id="provider-select"><option>OpenAI 兼容接口</option><option>自定义服务端 API</option></select></div></div><div class="field-block"><label class="field-label" for="model-name">模型标识（只读，来自服务端）</label><input class="control" id="model-name" value="${esc(serviceState.model || "")}" placeholder="由服务端 LLM_MODEL 决定" readonly autocomplete="off" /></div><div class="field-block"><label class="field-label" for="endpoint-url">生成接口</label><input class="control" id="endpoint-url" value="/api/generate" readonly autocomplete="url" /></div><button class="plain-button save-static" type="submit">${icon("refresh")}重新检测服务</button></form><div class="notice-box"><strong>安全边界：</strong>不要把 API Key 写进 HTML、JavaScript、浏览器存储或公开仓库。它只应由服务端环境变量读取，前端只调用受控接口。</div></div></section>
    <aside class="settings-card settings-aside"><div class="settings-card-head"><h2>一次生成的完整链路</h2></div><div class="settings-card-body"><ul class="check-list"><li><span class="check-mark">01</span><span>提交维度、难度、地点、恐怖来源与目标</span><span class="setting-value">INPUT</span></li><li><span class="check-mark">02</span><span>服务端按维度与难度组装提示词并调用模型</span><span class="setting-value">SERVER</span></li><li><span class="check-mark">03</span><span>结构化返回规则、真相、选择、收益、代价与结局</span><span class="setting-value">JSON</span></li><li><span class="check-mark">04</span><span>逐字段校验，不合格自动重试一次</span><span class="setting-value">VERIFY</span></li><li><span class="check-mark">05</span><span>在工作台预览、收藏或复制档案</span><span class="setting-value">REVIEW</span></li></ul><div class="notice-box">校验会拦下三类问题：字段缺失或过短、规则条数不对、以及「把一条规则取反当第二条」这种无解写法。</div></div></aside></div>`;
}

/**
 * 账号页：未登录给登录/注册，登录后给账号信息和退出。
 *
 * 为什么不用弹窗：注册要填三项、还要给校验错误留位置，
 * 弹窗在手机上容易被键盘顶掉。单独一个视图最稳。
 */
function accountView() {
  const user = account.user;

  if (user) {
    const localCount = readStore(SAVED_KEY).length;
    const historyCount = readHistory().length;
    return `${heading("ACCOUNT · 06", "我的账号", "副本按账号隔离保存在服务端，换设备登录后仍能看到。", `<div class="record-count"><small>状态</small><strong>已登录</strong></div>`)}
      <div class="settings-grid">
        <section class="settings-card">
          <div class="settings-card-head"><h2>${esc(user.displayName || user.username)}</h2><span class="tag wine">云端档案</span></div>
          <div class="settings-card-body">
            <ul class="account-facts">
              <li><span>用户名</span><strong>${esc(user.username)}</strong></li>
              ${user.email ? `<li><span>邮箱</span><strong>${esc(user.email)}</strong></li>` : ""}
              <li><span>云端副本</span><strong>${cloudCases.length} 份</strong></li>
              <li><span>本机收藏 / 历史</span><strong>${localCount} / ${historyCount} 份</strong></li>
            </ul>
            <div class="notice-box">云端副本只有你能看到。同一台设备上的收藏与历史仍存在浏览器里，不会因为登录而上传。</div>
            <div class="account-actions">
              <button class="plain-button" type="button" data-action="refresh-cloud">${icon("refresh")}刷新云端副本</button>
              <button class="plain-button" type="button" data-action="logout">${icon("lock")}退出登录</button>
            </div>
          </div>
        </section>
        <section class="settings-card">
          <div class="settings-card-head"><h2>创作与游玩</h2><span class="tag">总览</span></div>
          <div class="settings-card-body">
            <div class="overview-grid" id="account-overview"><p class="overview-loading">正在统计…</p></div>
            <div class="notice-box">数字来自你在服务端保存的副本与对局，换设备登录也能看到。</div>
          </div>
        </section>
        <section class="settings-card">
          <div class="settings-card-head"><h2>数据与账号</h2><span class="tag">可带走 · 可删除</span></div>
          <div class="settings-card-body">
            <div class="account-actions">
              <button class="plain-button" type="button" data-action="export-all">${icon("file")}导出全部数据</button>
              <button class="plain-button" type="button" data-action="import-data">${icon("seed")}导入数据</button>
              <input type="file" id="import-file" accept="application/json,.json" hidden />
              <button class="plain-button danger" type="button" data-action="ask-delete">${icon("lock")}注销账号</button>
            </div>
            <div class="notice-box">导出的是一份 JSON，包含你的副本、对局、配图与分享记录。注销会删除全部内容，无法恢复。</div>
            <form class="settings-form" id="delete-form" hidden autocomplete="off">
              <p class="delete-warn">注销会永久删除这个账号下的所有副本、对局与配图，不能撤回。</p>
              <div class="delete-impact" id="delete-impact" hidden></div>
              <button class="plain-button" type="button" data-action="export-before-delete" hidden id="export-before-delete">${icon("file")}先导出再注销</button>
              <div class="field-block"><label class="field-label delete-confirm-label" for="delete-confirm">输入用户名 <strong>${esc(user.username)}</strong> 以确认</label><input class="control" id="delete-confirm" maxlength="40" placeholder="${esc(user.username)}" /></div>
              <div class="field-block"><label class="field-label" for="delete-password">当前密码</label><input class="control" id="delete-password" type="password" autocomplete="current-password" /></div>
              <p class="auth-error" id="delete-error" role="alert" hidden></p>
              <div class="account-actions">
                <button class="button-primary danger-solid" type="submit" id="delete-submit">确认注销</button>
                <button class="plain-button" type="button" data-action="cancel-delete">取消</button>
              </div>
            </form>
          </div>
        </section>
        <section class="settings-card">
          <div class="settings-card-head"><h2>修改密码</h2><span class="tag">${user.hasPassword ? "本地密码" : "linux.do 登录"}</span></div>
          <div class="settings-card-body">
            ${
              user.hasPassword
                ? `<form class="settings-form" id="password-form" autocomplete="off">
              <div class="field-block"><label class="field-label" for="pw-current">当前密码</label><input class="control" id="pw-current" type="password" autocomplete="current-password" required /></div>
              <div class="field-block"><label class="field-label" for="pw-next">新密码<span class="auth-hint">至少 8 位</span></label><input class="control" id="pw-next" type="password" autocomplete="new-password" required minlength="8" /></div>
              <div class="field-block"><label class="field-label" for="pw-confirm">再输一次</label><input class="control" id="pw-confirm" type="password" autocomplete="new-password" required minlength="8" /></div>
              <p class="auth-error" id="pw-error" role="alert" hidden></p>
              <button class="button-primary auth-submit" type="submit" id="pw-submit">保存新密码</button>
              <div class="notice-box">改完密码后，其它设备上的登录会失效，这台设备保持登录。忘记密码用下面的恢复码，不用再找管理员。</div>
            </form>`
                : `<div class="notice-box">这个账号是用 linux.do 登录的，没有本地密码，不需要（也不能）在这里改。<br />要设本地密码，请先用同一个邮箱注册一个本地账号再绑定。</div>`
            }
          </div>
        </section>
        ${
          user.hasPassword
            ? `<section class="settings-card">
          <div class="settings-card-head"><h2>恢复码</h2><span class="tag">忘了密码的自救</span></div>
          <div class="settings-card-body">
            <div class="notice-box">这里没有邮箱找回。生成一枚恢复码抄下来收好：忘记密码时在登录页用它重设。<b>只显示这一次</b>，用过就作废，重新生成会顶掉旧的。</div>
            <div class="account-actions">
              <button class="plain-button" type="button" data-action="issue-recovery">${icon("lock")}生成恢复码</button>
            </div>
            <div class="recovery-result" id="recovery-result" hidden>
              <p class="recovery-hint">抄下来，关掉这个页面就看不到了：</p>
              <code class="recovery-code" id="recovery-code"></code>
            </div>
            <p class="auth-error" id="recovery-error" role="alert" hidden></p>
          </div>
        </section>`
            : ""
        }
        <aside class="settings-card settings-aside">
          <div class="settings-card-head"><h2>数据归属</h2></div>
          <div class="settings-card-body">
            <ul class="check-list">
              <li><span class="check-mark">01</span><span>你在工作台生成的副本会存到你的账号下</span><span class="setting-value">CLOUD</span></li>
              <li><span class="check-mark">02</span><span>配图由服务端生成，只有本人能取</span><span class="setting-value">PRIVATE</span></li>
              <li><span class="check-mark">03</span><span>其他账号既看不到也删不掉你的副本</span><span class="setting-value">ISOLATED</span></li>
            </ul>
          </div>
        </aside>
      </div>`;
  }

  const linuxdo = account.linuxdo
    ? `<a class="button-secondary oauth-button" href="/auth/linuxdo">${icon("moon")}用 linux.do 登录</a>`
    : `<div class="notice-box">linux.do 登录未配置。要启用需要在服务器上设置 LINUXDO_CLIENT_ID / LINUXDO_CLIENT_SECRET / LINUXDO_REDIRECT_URL。</div>`;

  return `${heading("ACCOUNT · 06", "登录 / 注册", "登录后副本按账号保存在服务端；不登录也能生成，只是收藏与历史留在本浏览器。", `<div class="record-count"><small>状态</small><strong>未登录</strong></div>`)}
    <div class="settings-grid">
      <section class="settings-card">
        <div class="settings-card-head"><h2>账号</h2><span class="tag">邮箱 + 密码</span></div>
        <div class="settings-card-body">
          <div class="auth-tabs" role="tablist">
            <button class="auth-tab is-active" type="button" role="tab" data-auth-tab="login" aria-selected="true">登录</button>
            <button class="auth-tab" type="button" role="tab" data-auth-tab="register" aria-selected="false">注册</button>
          </div>
          <form class="settings-form" id="auth-form" autocomplete="on">
            <div class="field-block">
              <label class="field-label" for="auth-username">用户名<span class="auth-hint" id="auth-username-hint"></span></label>
              <input class="control" id="auth-username" name="username" autocomplete="username" required minlength="3" maxlength="24" placeholder="3-24 个字符，可中文" />
            </div>
            <div class="field-block" id="auth-email-block" hidden>
              <label class="field-label" for="auth-email">邮箱<span class="auth-hint">（可选，仅作标识）</span></label>
              <input class="control" id="auth-email" name="email" type="email" autocomplete="email" placeholder="you@example.com" />
            </div>
            <div class="field-block">
              <label class="field-label" for="auth-password">密码</label>
              <input class="control" id="auth-password" name="password" type="password" autocomplete="current-password" required minlength="8" placeholder="至少 8 位" />
            </div>
            <p class="auth-error" id="auth-error" role="alert" hidden></p>
            <button class="button-primary auth-submit" type="submit" id="auth-submit">登录</button>
          </form>
          <button class="auth-link" type="button" data-action="toggle-recover">忘记密码？用恢复码重设</button>
          <form class="settings-form" id="recover-form" hidden autocomplete="off">
            <div class="field-block">
              <label class="field-label" for="recover-username">用户名</label>
              <input class="control" id="recover-username" name="username" autocomplete="username" required />
            </div>
            <div class="field-block">
              <label class="field-label" for="recover-code">恢复码<span class="auth-hint">在账号页生成，形如 XXXX-XXXX-XXXX-XXXX</span></label>
              <input class="control" id="recover-code" name="code" autocomplete="off" required placeholder="XXXX-XXXX-XXXX-XXXX" />
            </div>
            <div class="field-block">
              <label class="field-label" for="recover-password">新密码<span class="auth-hint">至少 8 位</span></label>
              <input class="control" id="recover-password" name="newPassword" type="password" autocomplete="new-password" required minlength="8" />
            </div>
            <p class="auth-error" id="recover-error" role="alert" hidden></p>
            <button class="button-primary auth-submit" type="submit" id="recover-submit">重设密码</button>
            <div class="notice-box">恢复码用过一次就作废，其它设备上的登录会被踢下线。没生成过恢复码的账号，只能由管理员在服务器上重置。</div>
          </form>
          <div class="auth-divider"><span>或</span></div>
          ${linuxdo}
        </div>
      </section>
      <aside class="settings-card settings-aside">
        <div class="settings-card-head"><h2>登录后有什么不同</h2></div>
        <div class="settings-card-body">
          <ul class="check-list">
            <li><span class="check-mark">01</span><span>生成的副本存到服务端，按账号隔离</span><span class="setting-value">CLOUD</span></li>
            <li><span class="check-mark">02</span><span>可以为副本生成场景图与角色图</span><span class="setting-value">ART</span></li>
            <li><span class="check-mark">03</span><span>换设备登录仍能看到自己的档案</span><span class="setting-value">SYNC</span></li>
          </ul>
          <div class="notice-box">密码用 scrypt 加盐哈希后存库，会话是 HttpOnly cookie。浏览器里不保存任何明文凭据。</div>
        </div>
      </aside>
    </div>`;
}

function bindAccount() {
  const form = document.querySelector("#auth-form");
  const passwordForm = document.querySelector("#password-form");

  if (passwordForm) {
    passwordForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const errorBox = document.querySelector("#pw-error");
      const submit = document.querySelector("#pw-submit");
      const current = document.querySelector("#pw-current").value;
      const next = document.querySelector("#pw-next").value;
      const confirm = document.querySelector("#pw-confirm").value;

      const fail = (message) => {
        if (errorBox) {
          errorBox.textContent = message;
          errorBox.hidden = false;
        }
      };
      if (errorBox) errorBox.hidden = true;
      if (!current) return fail("请输入当前密码");
      if (next.length < 8) return fail("新密码至少 8 位");
      if (next !== confirm) return fail("两次输入的新密码不一致");
      if (next === current) return fail("新密码不能和当前密码相同");

      submit.disabled = true;
      submit.textContent = "保存中…";
      try {
        const res = await api("/api/auth/password", { method: "POST", body: { currentPassword: current, newPassword: next } });
        if (!res.data?.ok) {
          fail(res.data?.message || "保存失败");
          return;
        }
        const revoked = Number(res.data.revokedSessions) || 0;
        showToast(revoked > 0 ? `密码已更新，其它 ${revoked} 台设备需要重新登录。` : "密码已更新。");
        renderView("account");
      } catch {
        fail("网络异常，未保存");
      } finally {
        submit.disabled = false;
        submit.textContent = "保存新密码";
      }
    });
  }

  if (!form) {
    // 已登录视图：只绑两个动作
    root.querySelectorAll('[data-action="logout"]').forEach((button) =>
      button.addEventListener("click", async () => {
        await api("/api/auth/logout", { method: "POST" });
        account.user = null;
        cloudCases = [];
        reflectAccount();
        showToast("已退出登录。");
        renderView("account");
      })
    );
    root.querySelectorAll('[data-action="refresh-cloud"]').forEach((button) =>
      button.addEventListener("click", async () => {
        await syncCloudCases();
        showToast(`已刷新，云端共 ${cloudCases.length} 份副本。`);
        renderView("account");
      })
    );
    return;
  }

  let mode = "login";
  const emailBlock = document.querySelector("#auth-email-block");
  const emailInput = document.querySelector("#auth-email");
  const passwordInput = document.querySelector("#auth-password");
  const errorBox = document.querySelector("#auth-error");
  const submit = document.querySelector("#auth-submit");

  const setMode = (next) => {
    mode = next;
    document.querySelectorAll("[data-auth-tab]").forEach((tab) => {
      const active = tab.dataset.authTab === next;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", String(active));
    });
    if (emailBlock) emailBlock.hidden = next !== "register";
    if (emailInput) emailInput.required = false;
    if (passwordInput) passwordInput.autocomplete = next === "register" ? "new-password" : "current-password";
    if (submit) submit.textContent = next === "register" ? "注册并登录" : "登录";
    if (errorBox) {
      errorBox.hidden = true;
      errorBox.textContent = "";
    }
  };

  document.querySelectorAll("[data-auth-tab]").forEach((tab) =>
    tab.addEventListener("click", () => setMode(tab.dataset.authTab))
  );

  const showError = (message) => {
    if (!errorBox) return;
    errorBox.textContent = message;
    errorBox.hidden = false;
  };

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (errorBox) errorBox.hidden = true;
    const username = document.querySelector("#auth-username").value.trim();
    const password = passwordInput.value;
    const email = emailInput ? emailInput.value.trim() : "";

    // 前端先做一遍，省一次往返；服务端仍然会再校验
    if (username.length < 3) return showError("用户名至少 3 个字符");
    if (password.length < 8) return showError("密码至少 8 位");

    submit.disabled = true;
    const original = submit.textContent;
    submit.textContent = mode === "register" ? "注册中…" : "登录中…";
    try {
      const path = mode === "register" ? "/api/auth/register" : "/api/auth/login";
      const res = await api(path, { method: "POST", body: { username, password, email } });
      if (!res.data?.ok) {
        showError(res.data?.message || "操作失败，请重试");
        return;
      }
      const moved = Number(res.data.migratedCases || 0);
      const suffix = moved > 0 ? ` 已同步游客期间的 ${moved} 份副本。` : "";
      await afterAuthSuccess(mode === "register" ? `注册成功，欢迎 ${res.data.user.username}。${suffix}` : `欢迎回来，${res.data.user.username}。${suffix}`);
    } catch {
      showError("网络异常，请稍后重试");
    } finally {
      submit.disabled = false;
      submit.textContent = original;
    }
  });

  setMode("login");

  /* ── 忘记密码：用恢复码重设 ──
     这是唯一免登录的改密码入口，前端不做"这个码对不对"的预判，
     一律交给服务端；失败提示照原样显示，因为服务端故意不区分原因。 */
  const recoverToggle = document.querySelector('[data-action="toggle-recover"]');
  const recoverForm = document.querySelector("#recover-form");
  if (recoverToggle && recoverForm) {
    recoverToggle.addEventListener("click", () => {
      recoverForm.hidden = !recoverForm.hidden;
      if (!recoverForm.hidden) document.querySelector("#recover-username")?.focus();
    });
  }
  if (recoverForm) {
    const recoverError = document.querySelector("#recover-error");
    const recoverSubmit = document.querySelector("#recover-submit");
    const showRecoverError = (message) => {
      if (!recoverError) return;
      recoverError.textContent = message;
      recoverError.hidden = false;
    };
    recoverForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (recoverError) recoverError.hidden = true;
      const username = document.querySelector("#recover-username").value.trim();
      const code = document.querySelector("#recover-code").value.trim();
      const newPassword = document.querySelector("#recover-password").value;
      if (username.length < 3) return showRecoverError("请输入用户名");
      if (!code) return showRecoverError("请输入恢复码");
      if (newPassword.length < 8) return showRecoverError("新密码至少 8 位");

      recoverSubmit.disabled = true;
      const original = recoverSubmit.textContent;
      recoverSubmit.textContent = "重设中…";
      try {
        const res = await api("/api/auth/recover", { method: "POST", body: { username, code, newPassword } });
        if (!res.data?.ok) {
          showRecoverError(res.data?.message || "重设失败，请检查用户名和恢复码。");
          return;
        }
        // 成功不等于登录：会话已全部吊销，回到登录页用新密码登一次
        recoverForm.reset();
        recoverForm.hidden = true;
        setMode("login");
        const nameInput = document.querySelector("#auth-username");
        if (nameInput) nameInput.value = username;
        showToast("密码已重设，请用新密码登录。");
      } catch {
        showRecoverError("网络异常，请稍后重试");
      } finally {
        recoverSubmit.disabled = false;
        recoverSubmit.textContent = original;
      }
    });
  }
}

const viewNames = { workbench: "生成副本", cases: "我的副本", rules: "副本图鉴", guide: "规则设定", playbook: "战绩册", account: "我的账号", model: "系统设置" };

function bindWorkbench() {
  const form = document.querySelector("#generator-form");
  form.querySelectorAll("button[data-group]").forEach((button) => {
    button.addEventListener("click", () => {
      const group = button.dataset.group;
      const value = button.dataset.value;
      if (group === "genre") {
        const profile = genreProfiles[value] || genreProfiles.horror;
        currentCaseKey = null;
        pendingSeries = null;
        currentSettings = {
          ...currentSettings,
          genre: profile.id,
          dimension: profile.defaults.dimension,
          place: profile.defaults.place,
          fear: profile.defaults.fear,
          task: profile.defaults.task,
          type: [profile.defaults.type],
          style: profile.defaults.style,
        };
        // 保留玩家选定的强度 ID；不同题材只切换其显示名与世界内容。
        currentRecord = genrePreviewRecord(profile);
        // 切换题材后整块重建，确保维度、来源、地点和任务选项同步切换。
        renderView("workbench");
        return;
      }
      if (group === "type") {
        const selected = new Set(currentSettings.type);
        if (selected.has(value)) selected.delete(value);
        else selected.add(value);
        currentSettings.type = [...selected];
        form.querySelectorAll(`[data-group="${group}"]`).forEach((item) => item.setAttribute("aria-pressed", String(selected.has(item.dataset.value))));
        return;
      }
      currentSettings[group] = value;
      form.querySelectorAll(`[data-group="${group}"]`).forEach((item) => item.setAttribute("aria-pressed", String(item === button)));
    });
  });
  form.querySelectorAll("select[data-group]").forEach((select) => {
    select.addEventListener("change", () => {
      const { group } = select.dataset;
      currentSettings[group] = group === "type" ? [select.value] : select.value;
      if (group === "dimension") currentSettings.dimension = select.value;
      if (group === "dimension") document.querySelector("#dimension-description").textContent = dimensionDescriptions[select.value];
      // 换难度时把"这份档案会多大"同步告诉用户
      if (group === "level") {
        const hint = document.querySelector("#difficulty-shape");
        if (hint) hint.textContent = difficultyShapeText(select.value);
      }
    });
  });
  form.querySelectorAll('[data-action="random"]').forEach((button) => button.addEventListener("click", () => {
    const profile = genreProfiles[currentSettings.genre] || genreProfiles.horror;
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
    const prompts = currentSettings.genre === "urban_martial"
      ? ["雨夜武馆", "异兽封锁区", "城市武道联赛", "失控训练阵列", "地下灵能交易"]
      : currentSettings.genre === "cultivation"
        ? ["灵脉枯竭的宗门", "无人认领的本命法器", "上古洞府阵眼", "师门因果委托", "云海试剑台"]
        : ["废弃医院", "无尽列车", "献祭仪式", "无人值守的校园", "月圆之夜的旧村"];
    document.querySelector("#description-input").value = pick(prompts);
    if (!lockedParams.has("dimension") && profile.dimensions?.length) {
      currentSettings.dimension = pick(profile.dimensions);
      const sel = document.querySelector("#dimension-select");
      if (sel) sel.value = currentSettings.dimension;
    }
    if (!lockedParams.has("style") && profile.styles?.length) {
      currentSettings.style = pick(profile.styles);
      const sel = document.querySelector("#quick-style");
      if (sel) sel.value = currentSettings.style;
    }
    if (!lockedParams.has("type") && profile.types?.length) {
      currentSettings.type = [pick(profile.types)];
      const sel = document.querySelector("#quick-type");
      if (sel) sel.value = currentSettings.type[0];
    }
    showToast(lockedParams.size ? "已随机未锁定参数，保留已锁设定。" : "已随机一套灵感与参数。");
  }));
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    // 已经有一次在跑就不重复提交，避免重复计费
    if (inflight) {
      showToast("正在生成中，请稍候。");
      return;
    }
    if (serviceState.ready === false) {
      // 已知没服务：直接走演示，不白等一次网络往返
      runDemoGeneration(collectGenerationInput(), "演示模式：服务端未接入模型，已用预设样例拼出副本。");
      return;
    }
    requestGenerationStream();
  });
  root.querySelectorAll('[data-action="save"]').forEach((button) => button.addEventListener("click", saveCurrentRecord));
  root.querySelectorAll('[data-action="copy"]').forEach((button) => button.addEventListener("click", copyCurrentRecord));
  root.querySelectorAll('[data-action="download"]').forEach((button) => button.addEventListener("click", () => downloadCurrentRecord("md")));
  root.querySelectorAll('[data-action="series"]').forEach((button) => button.addEventListener("click", startSeries));
  // 配图（重新生成配图 / 单张重画）统一走 root 事件委托，避免 refreshArtBlock/updatePreview 重绘后失灵
  // 分享
  root.querySelectorAll('[data-action="share"]').forEach((button) => button.addEventListener("click", shareCurrentCase));
  root.querySelectorAll('[data-action="copy-share"]').forEach((button) => button.addEventListener("click", copyShareLink));
  root.querySelectorAll('[data-action="revoke-share"]').forEach((button) => button.addEventListener("click", revokeShare));
  // 编辑副本
  root.querySelectorAll('[data-action="edit"]').forEach((button) => button.addEventListener("click", openEditSheet));
  root.querySelectorAll('[data-action="cancel-edit"]').forEach((button) => button.addEventListener("click", closeEditSheet));
  root.querySelectorAll('[data-action="save-edit"]').forEach((button) => button.addEventListener("click", saveEdit));
  // 试玩
  root.querySelectorAll('[data-action="play"]').forEach((button) => button.addEventListener("click", startPlay));
  root.querySelectorAll('[data-action="daily-play"]').forEach((button) => button.addEventListener("click", startDailyPlay));

  // 生成状态条上的两个动作：重试 / 取消
  root.querySelectorAll('[data-action="retry-generate"]').forEach((button) =>
    button.addEventListener("click", () => {
      if (inflight) {
        showToast("上一次生成还没结束，等它完成或点「取消」。");
        revealConsole();
        return;
      }
      requestGenerationStream();
    })
  );
  root.querySelectorAll('[data-action="cancel-generate"]').forEach((button) =>
    button.addEventListener("click", () => {
      if (inflight) inflight.abort("cancel");
    })
  );

  // 控制台收起/展开：只影响显示，不影响已经收到的内容
  root.querySelectorAll('[data-action="toggle-console"]').forEach((button) =>
    button.addEventListener("click", () => {
      const box = document.querySelector("#build-console");
      if (!box) return;
      const collapsed = box.dataset.collapsed === "true";
      box.dataset.collapsed = collapsed ? "false" : "true";
      consoleFeed.open = collapsed;
      button.textContent = collapsed ? "收起" : "展开";
      button.setAttribute("aria-expanded", collapsed ? "true" : "false");
    })
  );
  root.querySelectorAll('[data-action="toggle-details"]').forEach((button) => button.addEventListener("click", () => {
    const details = document.querySelector(".archive-detail");
    details.open = !details.open;
  }));
  root.querySelectorAll('[data-action="new"]').forEach((button) => button.addEventListener("click", () => {
    currentCaseKey = null;
    pendingSeries = null;
    currentRecord = structuredClone(records[0]);
    currentSettings = { genre: "horror", type: ["恐怖探索"], level: "mild", size: "中型副本", style: "中式恐怖", dimension: "现实层", place: "钟楼废墟", fear: "记忆与身份", task: "寻找遗失的钥匙" };
    renderView("workbench");
    showToast("已开启新的副本设定。");
  }));
  root.querySelectorAll('[data-action="next-case"]').forEach((button) => button.addEventListener("click", () => {
    currentCaseKey = null;
    const currentIndex = records.findIndex((record) => record.id === currentRecord.id);
    currentRecord = structuredClone(records[(currentIndex + 1) % records.length]);
    currentSettings = settingsFromRecord(currentRecord);
    renderView("workbench");
  }));
  root.querySelectorAll("[data-select-record]").forEach((button) => button.addEventListener("click", () => {
    const record = records.find((item) => item.id === button.dataset.selectRecord);
    if (record) {
      currentCaseKey = null;
      currentRecord = structuredClone(record);
      currentSettings = settingsFromRecord(record);
      renderView("workbench");
      document.querySelector("#case-preview").scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }));

  // 每次重绘后把服务状态刷回界面（徽标、脚注、演示横幅）
  reflectServiceState();

  // 视图是重建的，但生成请求是全局的：切回来要把进度和结果接上
  restoreGenerationUi();
}

function updatePreview(record) {
  cancelIllustration();
  if (!document.querySelector("#draft-label") || !document.querySelector("#case-title")) return;
  const isModel = record.source === "model";
  document.querySelector("#draft-label").textContent = isModel
    ? `模型生成 · ${record.id}`
    : record.source === "demo"
      ? `演示样例 · ${record.id}`
      : `预设样例 · ${record.id}`;
  resetCover(record);
  document.querySelector("#case-place").textContent = `${record.place} / ${record.label}`;
  document.querySelector("#case-title").textContent = record.title;
  document.querySelector("#case-type").textContent = record.type || "恐怖探索";
  document.querySelector("#case-genre").textContent = genreProfiles[record.genre]?.name || "恐怖怪谈";
  document.querySelector("#case-stamp").innerHTML = `${genreProfiles[record.genre]?.name === "都市高武" ? "武道" : genreProfiles[record.genre]?.name === "修仙玄幻" ? "修行" : "异闻"}<br />存档`;
  document.querySelector("#case-size").textContent = record.size || "中型副本";
  document.querySelector("#case-level").textContent = difficultyDisplayLabel(record);
  document.querySelector("#case-style").textContent = record.style || "中式恐怖";
  document.querySelector("#case-dimension").textContent = record.dimension || "现实层";
  document.querySelector("#case-source").textContent = `${record.genre && record.genre !== "horror" ? "题材核心" : "异常机制"} · ${record.fear}`;
  document.querySelector("#case-truth-label").textContent = record.genre && record.genre !== "horror" ? "事件真相" : "隐藏真相";
  document.querySelector("#case-task").textContent = record.task;
  document.querySelector("#case-id").textContent = `${record.id} / REV.01`;
  document.querySelector("#case-intro").textContent = record.intro;
  document.querySelector("#case-mechanism").textContent = record.mechanism;
  document.querySelector("#case-truth").textContent = record.truth;
  document.querySelector("#case-reward").textContent = record.reward;
  document.querySelector("#case-cost").textContent = record.cost;
  const ruleHtml = record.rules
    .map((rule, index) => `<li><span class="rule-index">0${index + 1}</span><span class="rule-text">${esc(rule)}</span><span class="rule-marker">●</span></li>`)
    .join("");
  document.querySelector("#rule-list").innerHTML = ruleHtml;
  const playerRules = document.querySelector("#player-rule-list");
  if (playerRules) playerRules.innerHTML = ruleHtml;
  const auditOut = document.querySelector("#case-audit-output");
  if (auditOut) { auditOut.hidden = true; auditOut.innerHTML = ""; }
  const v2Out = document.querySelector("#case-v2-output");
  if (v2Out) { v2Out.hidden = true; v2Out.innerHTML = ""; }
  const regenOut = document.querySelector("#case-regen-output");
  if (regenOut) { regenOut.hidden = true; regenOut.innerHTML = ""; }

  // 关键选择与结局是本次新增的两个区块，生成结果一定有；预设样例也补齐了
  const choices = document.querySelector("#case-choices");
  if (choices) choices.innerHTML = choicesMarkup(record.keyChoices);

  // 实体与配图槽位要整块重绘：实体数量随副本变化，图也要重新挂
  const entities = document.querySelector("#case-entities");
  if (entities) entities.innerHTML = entitiesMarkup(record.entities, record.genre);
  const art = document.querySelector("#case-art");
  if (art) art.innerHTML = artMarkup(record);
  const endings = document.querySelector("#case-endings");
  if (endings) endings.innerHTML = endingsMarkup(record.endings);

  // 收藏按钮状态要跟当前档案同步，否则会出现「已收藏还能再收藏」
  const saveButton = document.querySelector('[data-action="save"]');
  if (saveButton) {
    const saved = isSaved(record.id);
    saveButton.setAttribute("aria-pressed", String(saved));
    saveButton.innerHTML = `${icon("bookmark")}${saved ? "已收藏" : "收藏副本"}`;
  }
}

/** 收藏当前档案，并同步按钮状态 */
function saveCurrentRecord() {
  const saved = toggleFavourite(currentRecord);
  const saveButton = document.querySelector('[data-action="save"]');
  if (saveButton) {
    saveButton.setAttribute("aria-pressed", String(saved));
    saveButton.innerHTML = `${icon("bookmark")}${saved ? "已收藏" : "收藏副本"}`;
  }
}

/**
 * 把一份副本拼成可复制的纯文本。
 *
 * 抽成独立函数是因为「复制档案」和「导出文件」要用同一份内容——
 * 各写一份迟早漂移，改了这边忘了那边。
 */
function recordToText(record) {
  const lines = [
    `# ${record.title}`,
    `档案编号：${record.id}`,
    `题材核心：${genreProfiles[record.genre]?.name || "恐怖怪谈"} · ${record.fear} · 地点：${record.place}`,
    `副本题材：${genreProfiles[record.genre]?.name || "恐怖怪谈"} · 维度：${record.dimension || "现实层"} · 难度：${difficultyDisplayLabel(record)}`,
    `副本规模：${record.size} · 风格：${record.style}`,
    `行动目标：${record.task}`,
    "",
    `简介：${record.intro}`,
    `运行机制：${record.mechanism}`,
    "",
    "入场须知：",
    ...record.rules.map((rule, index) => `${index + 1}. ${rule}`),
    "",
    `隐藏真相：${record.truth}`,
    "",
  ];

  if (Array.isArray(record.keyChoices) && record.keyChoices.length) {
    lines.push("关键选择：");
    record.keyChoices.forEach((item, index) => {
      lines.push(`${index + 1}. ${item.choice}`);
      lines.push(`   → ${item.consequence}`);
    });
    lines.push("");
  }

  lines.push(`副本遗产：${record.reward}`);
  lines.push(`副本代价：${record.cost}`);

  // 实体以前漏在复制内容外：主持人拿不到角色描述，等于少半份档案
  if (Array.isArray(record.entities) && record.entities.length) {
    lines.push("", "异常实体：");
    record.entities.forEach((item, index) => {
      lines.push(`【${index + 1}】${item.name}`);
      if (item.form) lines.push(`  外形：${item.form}`);
      if (item.behavior) lines.push(`  行为：${item.behavior}`);
      if (item.tell) lines.push(`  破绽：${item.tell}`);
    });
  }

  if (Array.isArray(record.endings) && record.endings.length) {
    lines.push("", "结局分支：");
    record.endings.forEach((item, index) => {
      lines.push(`【${index + 1}】${item.title}`);
      lines.push(`  条件：${item.condition}`);
      if (item.text) lines.push(`  描写：${item.text}`);
    });
  }

  return lines.join("\n");
}

async function copyCurrentRecord() {
  const text = recordToText(currentRecord);
  try {
    await navigator.clipboard.writeText(text);
    showToast("完整副本档案已复制。");
  } catch {
    showToast("浏览器未开放剪贴板权限，请手动选中档案内容。");
  }
}

/**
 * 导出成文件。
 *
 * 用 Blob + 临时 a 标签，不经过服务端——不占额度、不需要登录、离线也能导。
 * 默认 .md：贴进笔记、Issue、wiki 都是现成排版；开团前想直接念，
 * 用任意编辑器打开就行，所以没有再单独做 .txt 按钮（多一个按钮反而难选）。
 */
/**
 * 把一个字符串存成文件下载。
 *
 * 单份导出和系列导出都走这里——两边各自拼一套 Blob/a 标签，
 * 迟早有一边忘了 revoke 或者忘了过滤文件名里的非法字符。
 */
function downloadText(text, filename, mime = "text/markdown;charset=utf-8") {
  const safe = String(filename || "副本").replace(/[\\/:*?"<>|]/g, "").slice(0, 60);
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = safe;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // 立刻 revoke 在某些浏览器会让下载中断，推迟一帧更稳
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return safe;
}

function downloadCurrentRecord(format = "md") {
  const record = currentRecord;
  if (!record) return;
  const isMarkdown = format === "md";
  const name = downloadText(recordToText(record), `${record.title || "副本"}.${isMarkdown ? "md" : "txt"}`, isMarkdown ? "text/markdown;charset=utf-8" : "text/plain;charset=utf-8");
  showToast(`已导出 ${name}`);
}

async function fetchAsDataUrl(url) {
  if (!url) return "";
  try {
    const res = await fetch(url, { credentials: "same-origin" });
    if (!res.ok) return "";
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === "string" ? reader.result : "");
      reader.onerror = () => resolve("");
      reader.readAsDataURL(blob);
    });
  } catch {
    return "";
  }
}

/** 导出带内嵌配图的独立离线 HTML 档案卡，双击即可离线阅读或发到群里分享 */
async function exportCurrentRecordHtml() {
  const record = currentRecord;
  if (!record) return;
  showToast("正在打包图文档案…");
  const artUrls = {};
  if (currentCaseKey) {
    try {
      const res = await api(`/api/cases/${encodeURIComponent(currentCaseKey)}/images`);
      for (const item of res.data?.images || []) {
        if (item.status === "ready") artUrls[item.target] = `/media/${currentCaseKey}/${item.target}`;
      }
    } catch {
      /* ignore */
    }
  }
  const coverSrc = await fetchAsDataUrl(artUrls.scene || record.sceneUrl || coverImageOf(record));
  const entities = Array.isArray(record.entities) ? record.entities : [];
  const entityDataUrls = await Promise.all(entities.map((_, i) => fetchAsDataUrl(artUrls["entity-" + i])));
  const genreName = genreProfiles[record.genre]?.name || "恐怖怪谈";
  const entityTitle = record.genre === "urban_martial" ? "关键人物与强敌" : record.genre === "cultivation" ? "关键人物与灵物" : "诡异实体";
  const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(record.title)} · 歧路档案</title><style>
body{margin:0;background:#0c0a0d;color:#e7ddd9;font:15px/1.75 "Noto Serif SC","Songti SC",serif;padding:24px 16px}
.card{max-width:860px;margin:0 auto;border:1px solid rgba(176,72,76,.45);background:#141014;box-shadow:0 20px 60px rgba(0,0,0,.6)}
.hero{position:relative;aspect-ratio:16/9;background:#1c1517;overflow:hidden}
.hero img{width:100%;height:100%;object-fit:cover;display:block}
.hero-cap{position:absolute;inset:auto 0 0;padding:24px;background:linear-gradient(0deg,rgba(12,10,13,.94),transparent)}
.hero-cap h1{margin:6px 0 0;font-size:28px;color:#fff2ec}
.tags{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 14px}
.tag{padding:2px 8px;border:1px solid rgba(180,108,110,.45);font-size:12px;color:#e2c6c3;background:rgba(48,18,24,.55)}
.body{padding:24px}
h2{margin:24px 0 10px;padding-bottom:6px;border-bottom:1px solid rgba(156,92,96,.3);font-size:17px;color:#f0c4bc}
ol{padding-left:20px}li{margin:6px 0}
.entities{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px}
.entity{border:1px solid rgba(140,86,90,.35);background:#1b151a;overflow:hidden}
.entity img{width:100%;aspect-ratio:4/3;object-fit:cover;display:block}
.entity-copy{padding:12px}.entity-copy p{margin:4px 0;font-size:13px;color:#cabab8}
.endings{display:grid;gap:10px}.ending{padding:12px 14px;border:1px solid rgba(140,86,90,.35);background:#191418}
.grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;margin-top:16px}
.box{padding:12px 14px;border:1px solid rgba(140,86,90,.32);background:#181317}
.foot{padding:14px 24px;border-top:1px solid rgba(140,86,90,.25);font-size:12px;color:#998887;display:flex;justify-content:space-between}
</style></head><body><article class="card">
${coverSrc ? `<div class="hero"><img src="${coverSrc}" alt="${esc(record.place)}"><div class="hero-cap"><small>${esc(record.id)} · ${esc(record.place)} · ${esc(record.dimension || "")}</small><h1>${esc(record.title)}</h1></div></div>` : `<div class="body"><h1>${esc(record.title)}</h1></div>`}
<div class="body">
<div class="tags"><span class="tag">${esc(genreName)}</span><span class="tag">${esc(record.type || "")}</span><span class="tag">${esc(record.size || "")}</span><span class="tag">${esc(difficultyDisplayLabel(record))}</span><span class="tag">${esc(record.style || "")}</span></div>
<p>${esc(record.intro)}</p>
<h2>行动目标</h2><p>${esc(record.task)}</p>
<h2>运行机制与真相</h2><p><strong>核心：</strong>${esc(record.fear)} — ${esc(record.mechanism)}</p><p><strong>真相：</strong>${esc(record.truth)}</p>
<h2>入场须知</h2><ol>${(record.rules || []).map((r) => `<li>${esc(r)}</li>`).join("")}</ol>
${entities.length ? `<h2>${entityTitle}</h2><div class="entities">${entities.map((e, i) => `<div class="entity">${entityDataUrls[i] ? `<img src="${entityDataUrls[i]}" alt="${esc(e.name)}">` : ""}<div class="entity-copy"><strong>${esc(e.name)}</strong>${e.form ? `<p>形态：${esc(e.form)}</p>` : ""}${e.behavior ? `<p>行为：${esc(e.behavior)}</p>` : ""}${e.tell ? `<p>破绽：${esc(e.tell)}</p>` : ""}</div></div>`).join("")}</div>` : ""}
${(record.keyChoices || []).length ? `<h2>关键抉择</h2><ul>${record.keyChoices.map((c) => `<li>${esc(c)}</li>`).join("")}</ul>` : ""}
${(record.endings || []).length ? `<h2>结局分支</h2><div class="endings">${record.endings.map((e, i) => `<div class="ending"><strong>END 0${i + 1} · ${esc(e.title)}</strong><p><small>条件：${esc(e.condition || "")}</small></p><p>${esc(e.text || "")}</p></div>`).join("")}</div>` : ""}
<div class="grid2"><div class="box"><strong>副本遗产</strong><p>${esc(record.reward)}</p></div><div class="box"><strong>副本代价</strong><p>${esc(record.cost)}</p></div></div>
</div><footer class="foot"><span>歧路档案 · THE DREAD ARCHIVE</span><span>${esc(record.id)}</span></footer></article></body></html>`;
  const name = downloadText(html, `${record.title || "副本"}-图文档案.html`, "text/html;charset=utf-8");
  showToast(`已导出 ${name}`);
}

let creatorExportMod = null;

/** 打开「创作输出」预览弹窗：支持网文章节细纲 / TRPG 主持人手卡 / 云章创作包 JSON 实时预览、复制与下载 */
async function openCreatorStudio() {
  const record = currentRecord;
  if (!record) return;
  if (document.querySelector("#creator-mask")) return;

  try {
    if (!creatorExportMod) creatorExportMod = await import("/creator-export.mjs");
  } catch {
    showToast("创作输出模块加载失败，请刷新重试。");
    return;
  }

  const artMap = {};
  if (currentCaseKey) {
    try {
      const res = await api(`/api/cases/${encodeURIComponent(currentCaseKey)}/images`);
      for (const item of res.data?.images || []) {
        if (item.status === "ready") artMap[item.target] = `${window.location.origin}/media/${currentCaseKey}/${item.target}`;
      }
    } catch {
      /* ignore */
    }
  }

  let seriesRecords = [];
  if (currentCaseKey) {
    try {
      const sRes = await api(`/api/cases/${encodeURIComponent(currentCaseKey)}/series?full=1`);
      const items = (sRes.data?.series || []).map((x) => x.record).filter(Boolean);
      if (items.length > 1) seriesRecords = items;
    } catch {
      /* ignore */
    }
  }

  let activeKind = "novel-outline";
  let scope = "single";
  const currentOut = () =>
    scope === "series" && seriesRecords.length > 1
      ? creatorExportMod.buildSeriesCreatorExport(activeKind, seriesRecords, artMap)
      : creatorExportMod.buildCreatorExport(activeKind, record, artMap);

  const mask = document.createElement("div");
  mask.id = "creator-mask";
  mask.className = "welcome-mask";
  mask.setAttribute("role", "dialog");
  mask.setAttribute("aria-modal", "true");
  mask.setAttribute("aria-label", "创作输出工坊");

  const renderModal = () => {
    const out = currentOut();
    mask.innerHTML = `<section class="creator-modal">
      <header class="creator-head">
        <div>
          <p class="eyebrow"><span class="eyebrow-rule"></span>CREATOR STUDIO</p>
          <h2>创作输出 · ${esc(record.title || "当前副本")}</h2>
        </div>
        <button class="icon-button quiet" type="button" data-creator-close aria-label="关闭">✕</button>
      </header>
      <div class="creator-tabs" role="tablist">
        <button class="choice-chip ${activeKind === "novel-outline" ? "is-active" : ""}" type="button" role="tab" aria-selected="${activeKind === "novel-outline"}" data-creator-tab="novel-outline">网文章节细纲 (.md)</button>
        <button class="choice-chip ${activeKind === "trpg-handout" ? "is-active" : ""}" type="button" role="tab" aria-selected="${activeKind === "trpg-handout"}" data-creator-tab="trpg-handout">TRPG 主持人手卡 (.md)</button>
        <button class="choice-chip ${activeKind === "yuncai-pack" ? "is-active" : ""}" type="button" role="tab" aria-selected="${activeKind === "yuncai-pack"}" data-creator-tab="yuncai-pack">云章创作包 (.json)</button>
        ${seriesRecords.length > 1 ? `<button class="choice-chip ${scope === "series" ? "is-active" : ""}" type="button" data-creator-scope>${scope === "series" ? `整条系列（共 ${seriesRecords.length} 部）` : `切换为整条系列（${seriesRecords.length} 部）`}</button>` : ""}
      </div>
      <pre class="creator-preview" tabindex="0">${esc(out.content)}</pre>
      <footer class="creator-foot">
        <small>文件名：${esc(out.filename)} · 零等待本地转化</small>
        <div class="creator-actions">
          <button class="plain-button" type="button" data-creator-copy>${icon("file")}一键复制</button>
          <button class="button-secondary" type="button" data-creator-download>${icon("download")}下载文件</button>
          <button class="plain-button" type="button" data-creator-close>关闭</button>
        </div>
      </footer>
    </section>`;
  };

  const close = () => {
    document.removeEventListener("keydown", onKey);
    mask.remove();
  };
  const onKey = (e) => {
    if (e.key === "Escape") close();
  };

  mask.addEventListener("click", async (event) => {
    if (event.target === mask || event.target.closest("[data-creator-close]")) {
      close();
      return;
    }
    const tab = event.target.closest("[data-creator-tab]");
    if (tab) {
      activeKind = tab.dataset.creatorTab || "novel-outline";
      renderModal();
      return;
    }
    if (event.target.closest("[data-creator-scope]")) {
      scope = scope === "series" ? "single" : "series";
      renderModal();
      return;
    }
    if (event.target.closest("[data-creator-copy]")) {
      const out = currentOut();
      try {
        await navigator.clipboard.writeText(out.content);
        showToast(`已复制${out.label}。`);
      } catch {
        showToast("复制失败，请手动选中预览区内容复制。");
      }
      return;
    }
    if (event.target.closest("[data-creator-download]")) {
      const out = currentOut();
      downloadText(out.content, out.filename, out.mime);
      showToast(`已导出 ${out.filename}`);
    }
  });

  renderModal();
  document.body.appendChild(mask);
  document.addEventListener("keydown", onKey);
}


/**
 * 账号页的两个危险/重要动作。
 *
 * 注销是不可逆的，所以：
 *   1. 要点「注销账号」先展开表单（防误触）
 *   2. 要完整输入用户名
 *   3. 有本地密码的账号还要验密码
 * 三重确认听起来多，但这一个动作之后什么都没了。
 */

/**
 * 注销前把后果说清楚。
 *
 * "无法恢复"太抽象——用户不知道自己到底会失去几份副本。
 * 这里用总览数字拼一句具体的话，并在有内容时把「先导出再注销」的按钮亮出来。
 * 不做阻断：用户想删就该能删，只是让他知道自己删的是什么。
 */
function renderDeleteImpact() {
  const box = document.querySelector("#delete-impact");
  const btn = document.querySelector("#export-before-delete");
  const o = accountOverviewData;
  if (!box) return;
  if (!o) {
    box.hidden = true;
    if (btn) btn.hidden = true;
    return;
  }
  const parts = [];
  if (o.cases) parts.push(`${o.cases} 份副本`);
  if (o.series) parts.push(`${o.series} 个系列`);
  if (o.plays) parts.push(`${o.plays} 局对局`);
  if (o.endings) parts.push(`${o.endings} 个结局记录`);
  if (o.images) parts.push(`${o.images} 张配图`);
  if (!parts.length) {
    box.textContent = "这个账号下还没有保存任何内容。";
    box.hidden = false;
    if (btn) btn.hidden = true;
    return;
  }
  box.textContent = `将失去：${parts.join("、")}。`;
  box.hidden = false;
  if (btn) btn.hidden = false;
}
/**
 * 导出全部数据。两个按钮共用：账号页的「导出全部数据」和注销表单里的「先导出再注销」。
 * 抽成一个函数是为了保证两条路径导出的内容完全一致——不会出现"注销前导出的少了几项"。
 */
async function exportAllData(trigger) {
  if (trigger) trigger.disabled = true;
  try {
    const res = await fetch("/api/account/export", { headers: { Accept: "application/json" }, credentials: "same-origin" });
    if (!res.ok) throw new Error("failed");
    const text = await res.text();
    const name = downloadText(text, `dread-archive-${account.user?.username || "me"}.json`, "application/json;charset=utf-8");
    showToast(`已导出 ${name}`);
  } catch {
    showToast("导出失败，请重试。");
  } finally {
    if (trigger) trigger.disabled = false;
  }
}

function bindAccountDangerZone() {
  const exportBtn = document.querySelector('[data-action="export-all"]');
  if (exportBtn) exportBtn.addEventListener("click", () => exportAllData(exportBtn));

  // 恢复码：生成一次、只显示一次。不做任何本地保存——存了就等于把凭据留在这台机器上
  const recoveryBtn = document.querySelector('[data-action="issue-recovery"]');
  if (recoveryBtn) {
    recoveryBtn.addEventListener("click", async () => {
      const result = document.querySelector("#recovery-result");
      const codeEl = document.querySelector("#recovery-code");
      const errorEl = document.querySelector("#recovery-error");
      recoveryBtn.disabled = true;
      if (errorEl) errorEl.hidden = true;
      try {
        const res = await api("/api/account/recovery", { method: "POST", body: {} });
        if (!res.data?.ok) {
          if (errorEl) {
            errorEl.textContent = res.data?.message || "生成失败，请重试。";
            errorEl.hidden = false;
          }
          return;
        }
        if (codeEl) codeEl.textContent = res.data.code;
        if (result) result.hidden = false;
        showToast("恢复码已生成，请立刻抄下来。");
      } catch {
        if (errorEl) {
          errorEl.textContent = "生成失败，请检查网络后重试。";
          errorEl.hidden = false;
        }
      } finally {
        recoveryBtn.disabled = false;
      }
    });
  }

  // 导入：选文件 → 读文本 → POST，成功后刷新账号页
  const importBtn = document.querySelector('[data-action="import-data"]');
  const importFile = document.querySelector("#import-file");
  if (importBtn && importFile) {
    importBtn.addEventListener("click", () => importFile.click());
    importFile.addEventListener("change", async () => {
      const file = importFile.files?.[0];
      if (!file) return;
      importBtn.disabled = true;
      try {
        const text = await file.text();
        let payload = null;
        try {
          payload = JSON.parse(text);
        } catch {
          showToast("这个文件不是合法的 JSON。");
          return;
        }
        const res = await api("/api/account/import", { method: "POST", body: payload });
        if (!res.data?.ok) {
          showToast(res.data?.message || "导入失败。");
          return;
        }
        const dup = res.data.duplicates || 0;
        showToast(
          `已导入 ${res.data.casesImported} 份副本、${res.data.playsImported} 局记录。${dup ? `跳过 ${dup} 项已存在的。` : ""}`
        );
        await syncCloudCases();
        loadAccountOverview();
      } catch {
        showToast("导入失败，请重试。");
      } finally {
        importBtn.disabled = false;
        importFile.value = "";
      }
    });
  }

  // 注销前的"先导出"：导完不收表单，让用户自己决定还要不要删
  const exportBefore = document.querySelector("#export-before-delete");
  if (exportBefore) exportBefore.addEventListener("click", () => exportAllData(exportBefore));

  const form = document.querySelector("#delete-form");
  const askBtn = document.querySelector('[data-action="ask-delete"]');
  if (askBtn && form) {
    askBtn.addEventListener("click", () => {
      form.hidden = false;
      askBtn.disabled = true;
      renderDeleteImpact();
      document.querySelector("#delete-confirm")?.focus();
    });
  }
  document.querySelector('[data-action="cancel-delete"]')?.addEventListener("click", () => {
    if (form) form.hidden = true;
    if (askBtn) askBtn.disabled = false;
    const err = document.querySelector("#delete-error");
    if (err) err.hidden = true;
  });

  form?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const err = document.querySelector("#delete-error");
    const submit = document.querySelector("#delete-submit");
    const confirmText = document.querySelector("#delete-confirm")?.value?.trim() || "";
    const password = document.querySelector("#delete-password")?.value || "";
    const fail = (msg) => {
      if (err) {
        err.textContent = msg;
        err.hidden = false;
      }
    };
    if (!confirmText) return fail("请输入用户名以确认。");
    submit.disabled = true;
    try {
      const res = await api("/api/account", { method: "DELETE", body: { confirm: confirmText, password } });
      if (!res.data?.ok) {
        fail(res.data?.message || "注销失败，请检查用户名和密码。");
        return;
      }
      showToast("账号已注销，正在返回首页。");
      account.user = null;
      window.setTimeout(() => {
        location.href = "/";
      }, 900);
    } catch {
      fail("网络异常，请重试。");
    } finally {
      submit.disabled = false;
    }
  });
}
function bindCasebook() {
  // 删除云端副本：后端早就有 DELETE 接口，界面一直没接，导致档案只能进不能删
  document.querySelectorAll("[data-delete-case]").forEach((button) =>
    button.addEventListener("click", async (event) => {
      event.stopPropagation();
      const caseKey = button.dataset.deleteCase;
      const card = button.closest(".library-card");
      const title = card?.querySelector("h2")?.textContent || "这份副本";
      if (!window.confirm(`确定删除「${title}」？附带的配图也会一起删除，无法恢复。如果它在系列中间，后面的续作会自动接到上一层。`)) return;

      button.disabled = true;
      button.textContent = "删除中…";
      try {
        const res = await api(`/api/cases/${encodeURIComponent(caseKey)}`, { method: "DELETE" });
        if (res.data?.ok) {
          await syncCloudCases();
          showToast("已删除。");
          renderView("cases");
        } else {
          button.disabled = false;
          button.textContent = "删除";
          showToast("删除失败，请重试。");
        }
      } catch {
        button.disabled = false;
        button.textContent = "删除";
        showToast("网络异常，删除失败。");
      }
    })
  );
  document.querySelectorAll("[data-casebook-tab]").forEach((btn) =>
    btn.addEventListener("click", () => {
      casebookTab = btn.dataset.casebookTab || "cases";
      renderView("cases");
    })
  );
  if (casebookTab === "vault") {
    ensureCaseAuditor()
      .then((mod) => {
        const host = document.querySelector("#world-vault-host");
        if (!host) return;
        const vault = mod.extractWorldVault(libraryRecords());
        const gName = (g) => genreProfiles[g]?.name || "恐怖怪谈";
        const section = (title, items, kind) => `<div class="vault-group"><h3>${title} <span>${items.length}</span></h3><div class="vault-grid">${
          items.length
            ? items
                .slice(0, 12)
                .map(
                  (it) => `<article class="vault-card"><div class="vault-card-top"><strong>${esc(it.name)}</strong><small>${esc(gName(it.genre))}</small></div><p>${esc(it.note || it.form || it.mechanism || it.cost || "")}</p><div class="vault-card-foot"><span>出自《${esc(it.fromTitle)}》</span><button class="small-link use-mechanism" type="button" data-inherit-kind="${kind}" data-inherit-name="${esc(it.name)}" data-inherit-genre="${esc(it.genre)}" data-inherit-from="${esc(it.fromTitle)}">继承到新副本 →</button></div></article>`
                )
                .join("")
            : `<p class="vault-empty">暂无记录，生成副本后会自动沉淀到这里。</p>`
        }</div></div>`;
        host.innerHTML =
          section("地点与场景库", vault.places, "place") +
          section("角色与实体库", vault.entities, "entity") +
          section("核心规则机制库", vault.rules, "rule") +
          section("遗产与道具库", vault.artifacts, "artifact");
      })
      .catch(() => {});
  }
  const search = document.querySelector("#case-search");
  let activeGenre = "all";
  const applyCaseFilters = () => {
    const query = (search?.value || "").trim().toLowerCase();
    let visible = 0;
    document.querySelectorAll(".library-card").forEach((card) => {
      const matchText = !query || card.dataset.search.includes(query);
      const matchGenre = activeGenre === "all" || (card.dataset.genre || "horror") === activeGenre;
      const match = matchText && matchGenre;
      card.hidden = !match;
      if (match) visible += 1;
    });
    document.querySelector("#empty-search")?.classList.toggle("is-visible", visible === 0);
  };
  if (search) search.addEventListener("input", applyCaseFilters);
  document.querySelectorAll("[data-filter-genre]").forEach((btn) =>
    btn.addEventListener("click", () => {
      activeGenre = btn.dataset.filterGenre || "all";
      document.querySelectorAll("[data-filter-genre]").forEach((b) => {
        const on = b === btn;
        b.classList.toggle("is-active", on);
        b.setAttribute("aria-pressed", String(on));
      });
      applyCaseFilters();
    })
  );
  document.querySelectorAll("[data-quick-play]").forEach((button) =>
    button.addEventListener("click", () => {
      const target = libraryRecords().find((row) => row.record.id === button.dataset.quickPlay);
      const record = target?.record;
      if (!record) return;
      currentRecord = structuredClone(record);
      currentCaseKey = target.caseKey || null;
      currentSettings = settingsFromRecord(record);
      playRun = null;
      startPlay();
    })
  );
  document.querySelectorAll("[data-open]").forEach((button) => button.addEventListener("click", () => {
    // 必须从 libraryRecords() 里找：档案库现在有云端、收藏、生成历史、预设样例四种来源，
    // 只查 records + 收藏会让「生成历史」里的档案点不开（静默失败）。
    const target = libraryRecords().find((row) => row.record.id === button.dataset.open);
    const record = target?.record;
    if (record) {
      currentRecord = structuredClone(record);
      // 云端副本带 caseKey：记下来，打开时把已经画好的图挂回去
      currentCaseKey = target.caseKey || null;
      currentSettings = settingsFromRecord(record);
      renderView("workbench");
      const labels = { preset: "已打开预设档案。", cloud: "已打开云端档案。", saved: "已打开收藏档案。", history: "已打开历史档案。" };
      showToast(labels[target.kind] || "已打开档案。");
      // 云端副本：把生成过的配图挂回去，不重新生成
      if (target.kind === "cloud" && target.caseKey) {
        loadCaseImages(target.caseKey);
        loadSeriesChain();
      }
    }
  }));
}

function renderView(viewName) {
  // 换视图会重建整棵 DOM，正在跑的配图轮次必须作废（否则它会往旧节点里塞图）
  cancelIllustration();
  const views = {
    workbench: workbenchView,
    cases: casebookView,
    rules: rulesView,
    guide: guideView,
    account: accountView,
    model: modelView,
    playbook: playbookView,
  };
  const view = views[viewName] || views.workbench;
  // 记住是哪个导航按钮触发的切换：渲染完要把焦点放回导航，不然键盘用户会掉到 body 上
  const triggeredByNav = document.activeElement?.closest?.("[data-nav]") || null;
  const activeNavName = triggeredByNav?.dataset?.nav || null;

  root.innerHTML = view();
  root.dataset.currentView = viewName;
  document.body.dataset.currentView = viewName;
  // 切视图回到顶部：从试玩/档案库回来时，页面还停在上一个视图的滚动位置会很难受
  window.scrollTo({ top: 0, behavior: "instant" });

  /**
   * 焦点管理。
   *
   * 整棵 DOM 被换掉之后，原来的焦点节点已经不存在，浏览器会把焦点丢回 body。
   * 键盘用户这时按 Tab 会从头开始，等于每次切页都要重走一遍导航。
   * 所以：从导航点进来的，焦点还给导航；其它情况送到主内容容器，
   * 让 Tab 从这个视图的第一站开始。
   */
  if (activeNavName && viewName !== "workbench") {
    const sameNav = document.querySelector(`.nav-item[data-nav="${viewName}"]`);
    if (sameNav) sameNav.focus();
  } else if (viewName !== "workbench") {
    root.focus({ preventScroll: true });
  }
  // 工作台要顺带拉一次今日副本的全站战况（失败不影响页面）
  if (viewName === "workbench") {
    loadDailyStats();
    loadCaseCollection();
  }
  if (viewName === "playbook") loadPlaybook();
  if (viewName === "account") loadAccountOverview();
  crumb.textContent = viewNames[viewName] || viewNames.workbench;
  document.querySelectorAll("[data-nav]").forEach((button) => {
    const active = button.dataset.nav === viewName;
    button.classList.toggle("is-active", active && button.classList.contains("nav-item"));
    if (button.classList.contains("nav-item")) {
      if (active) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    }
  });
  if (viewName === "workbench") bindWorkbench();
  if (viewName === "cases") bindCasebook();
  if (viewName === "account") {
    bindAccount();
    bindAccountDangerZone();
  }
  if (viewName === "model") {
    document.querySelector("#settings-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      // 这里不保存任何密钥（浏览器里本来就没有），只是重新探测服务端状态
      await probeService();
      showToast(serviceState.ready ? `服务可用，当前模型：${serviceState.model || "已配置"}` : "服务不可用，仍在演示模式。");
      renderView("model");
    });
  }
}

document.addEventListener("click", (event) => {
  const navButton = event.target.closest("[data-nav]");
  if (navButton) {
    const viewName = navButton.dataset.nav;
    renderView(viewName);
    if (window.innerWidth < 760) root.scrollIntoView({ behavior: "smooth", block: "start" });
  }
});

/**
 * 重画按钮用事件委托。
 *
 * 配图区在 updatePreview 里会被整块重绘（换副本、编辑保存后都会），
 * 逐个绑监听的话，重绘之后按钮就变哑巴了 —— 实测踩到过。
 * 挂在 root 上只绑一次，节点换多少批都有效。
 */
root.addEventListener("click", (event) => {
  const illustrateAll = event.target.closest('[data-action="illustrate"]');
  if (illustrateAll) {
    event.preventDefault();
    illustrateCurrent({ force: true });
    return;
  }
  const dlHtml = event.target.closest('[data-action="download-html"]');
  if (dlHtml) {
    event.preventDefault();
    exportCurrentRecordHtml();
    return;
  }
  const studio = event.target.closest('[data-action="creator-studio"]');
  if (studio) {
    event.preventDefault();
    openCreatorStudio();
    return;
  }
  const perspBtn = event.target.closest("[data-set-perspective]");
  if (perspBtn) {
    event.preventDefault();
    previewPerspective = perspBtn.dataset.setPerspective || "creator";
    const panel = document.querySelector("#case-preview");
    if (panel) panel.dataset.perspective = previewPerspective;
    document.querySelectorAll("[data-set-perspective]").forEach((b) =>
      b.classList.toggle("is-active", b.dataset.setPerspective === previewPerspective)
    );
    showToast(previewPerspective === "player" ? "已切至玩家探索视角（隐藏真相与剧透）。" : "已切至创作者档案视角（显示完整设定）。");
    return;
  }
  const lockBtn = event.target.closest("[data-lock-param]");
  if (lockBtn) {
    event.preventDefault();
    const key = lockBtn.dataset.lockParam;
    const labels = { dimension: "维度", style: "风格", type: "类型" };
    if (lockedParams.has(key)) lockedParams.delete(key);
    else lockedParams.add(key);
    const on = lockedParams.has(key);
    lockBtn.classList.toggle("is-locked", on);
    lockBtn.setAttribute("aria-pressed", String(on));
    lockBtn.textContent = on ? `已锁${labels[key]}` : `锁${labels[key]}`;
    return;
  }
  const inheritBtn = event.target.closest("[data-inherit-kind]");
  if (inheritBtn) {
    event.preventDefault();
    const kind = inheritBtn.dataset.inheritKind;
    const name = inheritBtn.dataset.inheritName || "";
    const genre = inheritBtn.dataset.inheritGenre || "horror";
    const from = inheritBtn.dataset.inheritFrom || "";
    const profile = genreProfiles[genre] || genreProfiles.horror;
    currentCaseKey = null;
    currentSettings = {
      ...currentSettings,
      genre,
      dimension: profile.defaults?.dimension || profile.dimensions?.[0] || "现实层",
      style: profile.defaults?.style || profile.styles?.[0] || "中式恐怖",
      type: [profile.defaults?.type || profile.types?.[0] || "恐怖探索"],
      place: kind === "place" ? name : (profile.defaults?.place || profile.places?.[0] || ""),
      fear: kind === "rule" ? name : (profile.defaults?.fear || profile.sources?.[0] || ""),
    };
    renderView("workbench");
    const desc = document.querySelector("#description-input");
    if (desc) desc.value = `【世界观继承】承接《${from}》的${kind === "entity" ? "角色/实体" : kind === "place" ? "地点" : kind === "artifact" ? "遗产道具" : "机制"}「${name}」`;
    showToast(`已继承「${name}」到新副本工作台。`);
    return;
  }
  const auditBtn = event.target.closest('[data-action="run-audit"]');
  if (auditBtn) {
    event.preventDefault();
    const out = document.querySelector("#case-audit-output");
    if (!out || !currentRecord) return;
    out.hidden = false;
    out.innerHTML = `<p class="v2-loading">正在运行 7 项逻辑审查与 4 类模拟玩家通关测试…</p>`;
    Promise.all([
      ensureCaseAuditor(),
      playEngine ? Promise.resolve(playEngine) : import("/play-engine.mjs").then((m) => (playEngine = m)),
    ])
      .then(([auditor, engine]) => {
        const rep = auditor.auditCaseRecord(currentRecord, engine);
        out.innerHTML = `<div class="audit-card">
          <div class="audit-head">
            <div><strong>质量审查报告 · 评级 ${esc(rep.grade)}（${rep.score} / 100）</strong><small>4 类模拟玩家覆盖 ${rep.reachableEndings.length} / ${rep.totalEndings} 个结局</small></div>
            <button class="plain-button" type="button" data-action="run-ai-review">${icon("pulse")}召唤 AI 独立审查 Agent</button>
          </div>
          <div class="audit-checks">${rep.checks.map((c) => `<span class="audit-pill ${c.ok ? "is-ok" : "is-warn"}">${c.ok ? "✓" : "!"} ${esc(c.label)} · ${esc(c.detail)}</span>`).join("")}</div>
          <div class="sim-grid">${rep.simulations.map((s) => `<div class="sim-card ${s.survived ? "is-pass" : "is-fail"}"><strong>${esc(s.label)}</strong><p>${esc(s.endingTitle)}（${s.turns} 回合）</p><small>线索 ${s.clue} · 状态 ${s.sanity}</small></div>`).join("")}</div>
          ${rep.issues.length ? `<ul class="audit-issues">${rep.issues.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>` : `<p class="audit-pass-note">全部逻辑检查与模拟通关验证通过，未发现明显死局或规则冲突。</p>`}
          <div id="ai-review-host" hidden></div>
        </div>`;
      })
      .catch(() => {
        out.innerHTML = `<p class="v2-loading">审查模块加载失败，请刷新重试。</p>`;
      });
    return;
  }
  const aiRevBtn = event.target.closest('[data-action="run-ai-review"]');
  if (aiRevBtn) {
    event.preventDefault();
    const host = document.querySelector("#ai-review-host");
    if (!host || !currentRecord) return;
    aiRevBtn.disabled = true;
    host.hidden = false;
    host.innerHTML = `<p class="v2-loading">正在召唤独立对抗式 AI 审查 Agent（从 5 个维度找漏洞与套路）…</p>`;
    const key = currentCaseKey || "preview";
    api(`/api/cases/${encodeURIComponent(key)}/ai-review`, {
      method: "POST",
      body: key === "preview" ? { record: currentRecord } : {},
    })
      .then((res) => {
        const data = res?.data;
        if (!res?.ok || !data?.ok) {
          host.innerHTML = `<p class="v2-loading">${esc(data?.message || "AI 审查调用失败，请稍后重试。")}</p>`;
          return;
        }
        if (!data.aiReview) {
          host.innerHTML = `<p class="v2-loading">${esc(data.message || "未接入模型，仅展示本地确定性审查。")}</p>`;
          return;
        }
        const rv = data.aiReview;
        host.innerHTML = `<div class="ai-review-box">
          <div class="ai-review-top"><strong>AI 独立审查 Agent · ${rv.overallScore} / 100</strong><p>${esc(rv.verdict)}</p></div>
          ${rv.dimensions?.length ? `<div class="ai-dim-list">${rv.dimensions.map((d) => `<div class="ai-dim-row"><span>${esc(d.name)}</span><div class="ai-dim-bar"><i style="width:${d.score}%"></i></div><code>${d.score}</code><small>${esc(d.comment)}</small></div>`).join("")}</div>` : ""}
          ${rv.weaknesses?.length ? `<div class="ai-review-sec"><h5>发现的硬伤与漏洞</h5><ul>${rv.weaknesses.map((w) => `<li>${esc(w)}</li>`).join("")}</ul></div>` : ""}
          ${rv.rewriteSuggestions?.length ? `<div class="ai-review-sec"><h5>可执行修改建议</h5><ul>${rv.rewriteSuggestions.map((s) => `<li>${esc(s)}</li>`).join("")}</ul></div>` : ""}
          ${rv.strengths?.length ? `<div class="ai-review-sec"><h5>亮点保留</h5><ul>${rv.strengths.map((s) => `<li>${esc(s)}</li>`).join("")}</ul></div>` : ""}
        </div>`;
      })
      .catch(() => {
        host.innerHTML = `<p class="v2-loading">网络异常，AI 审查未能完成。</p>`;
      })
      .finally(() => {
        aiRevBtn.disabled = false;
      });
    return;
  }
  const regenToggle = event.target.closest('[data-action="toggle-regen"]');
  if (regenToggle) {
    event.preventDefault();
    const out = document.querySelector("#case-regen-output");
    if (!out || !currentRecord) return;
    if (!out.hidden && out.innerHTML) {
      out.hidden = true;
      return;
    }
    out.hidden = false;
    out.innerHTML = `<div class="v2-card regen-card">
      <div class="v2-editor-head">
        <strong>单模块 AI 局部重生成</strong>
        <small>${currentCaseKey ? "改完自动校验、落盘并联动审查" : "提示：请先保存为云端副本后使用"}</small>
      </div>
      <div class="regen-sections" role="group" aria-label="选择重生成模块">
        <button class="choice-chip is-active" type="button" data-regen-sec="rules">核心入场规则</button>
        <button class="choice-chip" type="button" data-regen-sec="entities">关键角色与实体</button>
        <button class="choice-chip" type="button" data-regen-sec="choices_endings">关键抉择与结局</button>
        <button class="choice-chip" type="button" data-regen-sec="world">世界观与真相</button>
        <button class="choice-chip" type="button" data-regen-sec="structure">V2 地图/时间线/线索链</button>
      </div>
      <div class="regen-input-row">
        <input class="control" id="regen-instruction" maxlength="240" placeholder="可选：补充修改方向（如：规则更隐晦、增加一个反转结局、强化实体破绽）" />
        <button class="primary-button" type="button" data-action="exec-regen" ${currentCaseKey ? "" : "disabled"}>AI 重生成该模块</button>
      </div>
      <p class="v2-loading" id="regen-status" hidden></p>
    </div>`;
    return;
  }
  const regenSecBtn = event.target.closest("[data-regen-sec]");
  if (regenSecBtn) {
    event.preventDefault();
    document.querySelectorAll("[data-regen-sec]").forEach((b) => b.classList.toggle("is-active", b === regenSecBtn));
    return;
  }
  const execRegenBtn = event.target.closest('[data-action="exec-regen"]');
  if (execRegenBtn) {
    event.preventDefault();
    if (!currentCaseKey) {
      showToast("请先将副本保存到「我的副本」后再局部重生成。");
      return;
    }
    const activeSec = document.querySelector("[data-regen-sec].is-active")?.dataset.regenSec || "rules";
    const instruction = document.querySelector("#regen-instruction")?.value?.trim() || "";
    const status = document.querySelector("#regen-status");
    execRegenBtn.disabled = true;
    if (status) {
      status.hidden = false;
      status.textContent = "正在调用模型定向重写该模块并做逻辑校验…";
    }
    api(`/api/cases/${encodeURIComponent(currentCaseKey)}/regenerate-section`, {
      method: "POST",
      body: { section: activeSec, instruction },
    })
      .then((res) => {
        if (!res?.ok || !res.data?.ok) {
          if (status) status.textContent = res?.data?.message || "局部重生成失败，请稍后重试。";
          return;
        }
        currentRecord = res.data.record;
        updatePreview(currentRecord);
        syncCloudCases().catch(() => {});
        const a = res.data.audit;
        showToast(a ? `局部重生成已保存 · 联动审查 ${a.grade}（${a.score} 分）。` : "局部重生成已保存。");
      })
      .catch(() => {
        if (status) status.textContent = "网络异常，局部重生成未完成。";
      })
      .finally(() => {
        execRegenBtn.disabled = false;
      });
    return;
  }
  const v2Btn = event.target.closest('[data-action="toggle-v2"]');
  if (v2Btn) {
    event.preventDefault();
    const out = document.querySelector("#case-v2-output");
    if (!out || !currentRecord) return;
    if (!out.hidden && out.innerHTML) {
      out.hidden = true;
      return;
    }
    out.hidden = false;
    ensureCaseAuditor()
      .then((auditor) => {
        const v2 = auditor.deriveCaseStructureV2(currentRecord);
        window.__v2Draft = {
          locations: v2.locations.map((l) => ({ ...l, links: Array.isArray(l.links) ? [...l.links] : [] })),
          timeline: v2.timeline.map((t) => ({ ...t })),
          clues: v2.clues.map((c) => ({ ...c })),
          selectedLoc: 0,
        };
        renderV2InteractiveEditor(out);
      })
      .catch(() => {
        out.innerHTML = `<p class="v2-loading">V2 结构模块加载失败。</p>`;
      });
    return;
  }
  const v2NodeClick = event.target.closest("[data-v2-select-loc]");
  if (v2NodeClick && window.__v2Draft) {
    event.preventDefault();
    window.__v2Draft.selectedLoc = Number(v2NodeClick.dataset.v2SelectLoc) || 0;
    renderV2InteractiveEditor(document.querySelector("#case-v2-output"));
    return;
  }
  const v2AddLoc = event.target.closest('[data-action="v2-add-loc"]');
  if (v2AddLoc && window.__v2Draft) {
    event.preventDefault();
    const n = window.__v2Draft.locations.length + 1;
    window.__v2Draft.locations.push({ id: `loc-${n}`, name: `新区域 ${n}`, access: "待定通行条件", links: [], note: "补充该区域线索或异常" });
    window.__v2Draft.selectedLoc = window.__v2Draft.locations.length - 1;
    renderV2InteractiveEditor(document.querySelector("#case-v2-output"));
    return;
  }
  const v2DelLoc = event.target.closest('[data-action="v2-del-loc"]');
  if (v2DelLoc && window.__v2Draft && window.__v2Draft.locations.length > 1) {
    event.preventDefault();
    const idx = window.__v2Draft.selectedLoc || 0;
    window.__v2Draft.locations.splice(idx, 1);
    window.__v2Draft.selectedLoc = Math.max(0, idx - 1);
    renderV2InteractiveEditor(document.querySelector("#case-v2-output"));
    return;
  }
  const v2AddTl = event.target.closest('[data-action="v2-add-tl"]');
  if (v2AddTl && window.__v2Draft) {
    event.preventDefault();
    const n = window.__v2Draft.timeline.length + 1;
    window.__v2Draft.timeline.push({ phase: `第${n}阶段`, title: "新增事件节点", event: "描述局势如何推进" });
    renderV2InteractiveEditor(document.querySelector("#case-v2-output"));
    return;
  }
  const v2AddClue = event.target.closest('[data-action="v2-add-clue"]');
  if (v2AddClue && window.__v2Draft) {
    event.preventDefault();
    const n = window.__v2Draft.clues.length + 1;
    window.__v2Draft.clues.push({ step: String(n).padStart(2, "0"), source: "现场线索", find: "可观察细节", leadsTo: "推导结论" });
    renderV2InteractiveEditor(document.querySelector("#case-v2-output"));
    return;
  }
  const v2SaveBtn = event.target.closest('[data-action="save-v2-editor"]');
  if (v2SaveBtn && window.__v2Draft && currentRecord) {
    event.preventDefault();
    syncV2DraftFromInputs();
    const payload = {
      locations: window.__v2Draft.locations,
      timeline: window.__v2Draft.timeline,
      clues: window.__v2Draft.clues,
    };
    v2SaveBtn.disabled = true;
    const finishSave = (savedRec) => {
      currentRecord = savedRec;
      renderV2InteractiveEditor(document.querySelector("#case-v2-output"));
      Promise.all([
        ensureCaseAuditor(),
        playEngine ? Promise.resolve(playEngine) : import("/play-engine.mjs").then((m) => (playEngine = m)),
      ])
        .then(([auditor, engine]) => {
          const rep = auditor.auditCaseRecord(currentRecord, engine);
          showToast(`V2 节点结构已保存 · 联动审查 ${rep.grade}（${rep.score} 分）。`);
        })
        .catch(() => showToast("V2 节点结构已保存。"));
    };
    if (currentCaseKey) {
      api(`/api/cases/${encodeURIComponent(currentCaseKey)}`, { method: "PATCH", body: payload })
        .then((res) => {
          if (!res?.ok || !res.data?.ok) {
            showToast(res?.data?.message || "保存 V2 结构失败。");
            return;
          }
          syncCloudCases().catch(() => {});
          finishSave(res.data.record);
        })
        .catch(() => showToast("网络异常，未保存 V2 结构。"))
        .finally(() => { v2SaveBtn.disabled = false; });
    } else {
      finishSave({ ...currentRecord, ...payload });
      v2SaveBtn.disabled = false;
    }
    return;
  }
  const useIndex = event.target.closest("[data-use-index]");
  if (useIndex) {
    event.preventDefault();
    const entry = indexEntries[Number(useIndex.dataset.useIndex)];
    if (entry && entry[4]) {
      const preset = entry[4];
      const profile = genreProfiles[preset.genre] || genreProfiles.horror;
      currentCaseKey = null;
      currentSettings = {
        ...currentSettings,
        genre: preset.genre,
        dimension: preset.dimension || profile.defaultDimension,
        style: preset.style || profile.styles[0],
        fear: preset.fear || profile.fears[0],
        place: preset.place || profile.places[0],
        type: [profile.types[0]],
        task: profile.tasks[0],
      };
      renderView("workbench");
      showToast(`已带入「${entry[0]}」设定，可直接点开始生成。`);
    }
    return;
  }
  const redo = event.target.closest("[data-redo]");
  if (!redo) return;
  event.preventDefault();
  illustrateOne(redo.dataset.redo);
});

renderView("workbench");

/**
 * 启动顺序：先看是不是分享链接。
 * 是的话整页切成只读视图，不再进工作台、也不再探测生成服务。
 */
maybeRenderShareView()
  .then((isShare) => {
    if (isShare) return null;

    /**
     * 不是分享页才走正常启动。
     *
     * 顺序是刻意的：先把界面出来（静态样例可看），再把真实服务状态覆盖上去。
     * 反过来的话，服务端没启动时页面要多等一次失败请求才出内容。
     */
    probeService().catch(() => {
      serviceState = { ready: false, model: "", dailyUsed: 0, dailyCap: 0 };
      reflectServiceState();
    });

    // 非分享页：首次访问的人先知道这站还能干什么，看过的不会再弹
    openWelcome();
    bindNetworkStatus();
    bindKeyboardState();

    /**
     * 再拉一次账号态。账号接口失败不该让页面按"未登录"锁死功能，
     * 失败只是回落成游客态，界面照常可用。
     */
    return loadAccount()
      .then(() => (isLoggedIn() ? syncCloudCases() : null))
      .catch(() => {
        account = { user: null, linuxdo: false, images: false };
        reflectAccount();
      });
  })
  .catch(() => {});

/* 从 linux.do 回调回来时带 ?login=ok|failed|denied，给一句结果提示 */
(() => {
  const params = new URLSearchParams(window.location.search);
  const result = params.get("login");
  if (!result) return;
  const reason = params.get("reason") || "";
  const reasonText = {
    redirect_uri_mismatch: "回调地址和 linux.do 应用里登记的不一致，请核对是否为 https://horror.yuncai.site/auth/linuxdo/callback",
    access_denied: "你在 linux.do 那边拒绝了授权。",
    invalid_scope: "linux.do 应用没有开启 openid/profile/email 权限。",
    invalid_client: "Client ID 或 Secret 不对，请重新确认。",
  };
  const messages = {
    ok: "linux.do 登录成功。",
    failed: "linux.do 登录失败，请重试。",
    denied: reasonText[reason] || "已取消 linux.do 授权。",
    "state-invalid": "登录会话已过期，请重新发起。",
    "oauth-disabled": "linux.do 登录尚未配置。",
  };
  showToast(messages[result] || "登录流程已结束。");
  // 把参数从地址栏去掉，避免刷新时重复提示
  window.history.replaceState({}, "", window.location.pathname);
})();





























































/** 将 V2 可视化编辑器的输入框同步回草稿对象 */
function syncV2DraftFromInputs() {
  const d = window.__v2Draft;
  if (!d) return;
  const idx = d.selectedLoc || 0;
  const loc = d.locations[idx];
  if (loc) {
    const n = document.querySelector("#v2-loc-name")?.value?.trim();
    const a = document.querySelector("#v2-loc-access")?.value?.trim();
    const l = document.querySelector("#v2-loc-links")?.value || "";
    const note = document.querySelector("#v2-loc-note")?.value?.trim();
    if (n !== undefined && n) loc.name = n;
    if (a !== undefined) loc.access = a;
    loc.links = l.split(/[,，、/]/).map((s) => s.trim()).filter(Boolean);
    if (note !== undefined) loc.note = note;
  }
  document.querySelectorAll("[data-v2-tl-idx]").forEach((row) => {
    const i = Number(row.dataset.v2TlIdx);
    if (!d.timeline[i]) return;
    d.timeline[i].phase = row.querySelector("[data-tl-field='phase']")?.value?.trim() || d.timeline[i].phase;
    d.timeline[i].title = row.querySelector("[data-tl-field='title']")?.value?.trim() || d.timeline[i].title;
    d.timeline[i].event = row.querySelector("[data-tl-field='event']")?.value?.trim() || "";
  });
  document.querySelectorAll("[data-v2-clue-idx]").forEach((row) => {
    const i = Number(row.dataset.v2ClueIdx);
    if (!d.clues[i]) return;
    d.clues[i].source = row.querySelector("[data-clue-field='source']")?.value?.trim() || "";
    d.clues[i].find = row.querySelector("[data-clue-field='find']")?.value?.trim() || "";
    d.clues[i].leadsTo = row.querySelector("[data-clue-field='leadsTo']")?.value?.trim() || "";
  });
}

/** 渲染交互式 SVG 地点拓扑图 + 时间线/线索链编辑器 */
function renderV2InteractiveEditor(host) {
  const d = window.__v2Draft;
  if (!host || !d) return;
  const locs = d.locations;
  const sel = Math.min(d.selectedLoc || 0, Math.max(0, locs.length - 1));
  d.selectedLoc = sel;

  // 计算每个节点在 SVG 画布中的坐标（双排拓扑布局）
  const cols = Math.max(2, Math.ceil(locs.length / 2));
  const nodeW = 156;
  const nodeH = 54;
  const gapX = 36;
  const gapY = 46;
  const pad = 20;
  const svgW = pad * 2 + cols * nodeW + (cols - 1) * gapX;
  const rows = locs.length > 2 ? 2 : 1;
  const svgH = pad * 2 + rows * nodeH + (rows - 1) * gapY;

  const pos = locs.map((_, i) => {
    const r = i < cols ? 0 : 1;
    const c = r === 0 ? i : i - cols;
    const x = pad + c * (nodeW + gapX);
    const y = pad + r * (nodeH + gapY);
    return { x, y, cx: x + nodeW / 2, cy: y + nodeH / 2 };
  });

  // 根据 links 匹配有向边（模糊匹配节点名，若无显式连线则按顺序连接保证拓扑可见）
  const edges = [];
  locs.forEach((loc, i) => {
    const targets = (loc.links || [])
      .map((lk) => locs.findIndex((other, j) => j !== i && (other.name.includes(lk) || lk.includes(other.name))))
      .filter((j) => j >= 0);
    if (targets.length) {
      targets.forEach((j) => edges.push([i, j]));
    } else if (i + 1 < locs.length) {
      edges.push([i, i + 1]);
    }
  });

  const edgeSvg = edges
    .map(([a, b]) => {
      const p1 = pos[a];
      const p2 = pos[b];
      return `<line x1="${p1.cx}" y1="${p1.cy}" x2="${p2.cx}" y2="${p2.cy}" class="v2-edge" marker-end="url(#v2-arrow)" />`;
    })
    .join("");

  const nodeSvg = locs
    .map((loc, i) => {
      const p = pos[i];
      const active = i === sel;
      return `<g class="v2-svg-node ${active ? "is-selected" : ""}" data-v2-select-loc="${i}" transform="translate(${p.x},${p.y})">
        <rect width="${nodeW}" height="${nodeH}" rx="4" />
        <text x="10" y="22" class="v2-svg-title">${esc(String(loc.name).slice(0, 12))}</text>
        <text x="10" y="40" class="v2-svg-sub">${esc(String(loc.access || "自由通行").slice(0, 15))}</text>
      </g>`;
    })
    .join("");

  const cur = locs[sel] || { name: "", access: "", links: [], note: "" };

  host.innerHTML = `<div class="v2-card v2-editor">
    <div class="v2-editor-head">
      <strong>V2 可视化节点图编辑器</strong>
      <div class="v2-editor-actions">
        <button class="plain-button" type="button" data-action="v2-add-loc">+ 新增地点</button>
        <button class="primary-button" type="button" data-action="save-v2-editor">保存 V2 结构并联动审查</button>
      </div>
    </div>
    <h4>A. 副本地图拓扑（点击画布节点编辑）</h4>
    <div class="v2-svg-wrap">
      <svg class="v2-svg-graph" viewBox="0 0 ${svgW} ${svgH}" role="img" aria-label="副本地图节点连线图">
        <defs>
          <marker id="v2-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#b96d68" />
          </marker>
        </defs>
        ${edgeSvg}
        ${nodeSvg}
      </svg>
    </div>
    <div class="v2-loc-inspector">
      <div class="v2-loc-fields">
        <label><span>节点名称</span><input class="control" id="v2-loc-name" value="${esc(cur.name)}" /></label>
        <label><span>通行条件</span><input class="control" id="v2-loc-access" value="${esc(cur.access || "")}" /></label>
        <label><span>相连区域（逗号分隔）</span><input class="control" id="v2-loc-links" value="${esc((cur.links || []).join("，"))}" /></label>
        <label><span>区域异常与线索</span><input class="control" id="v2-loc-note" value="${esc(cur.note || "")}" /></label>
      </div>
      ${locs.length > 1 ? `<button class="small-link" type="button" data-action="v2-del-loc">删除当前节点</button>` : ""}
    </div>
    <div class="v2-subhead"><h4>B. 事件时间线</h4><button class="small-link" type="button" data-action="v2-add-tl">+ 新增阶段</button></div>
    <div class="v2-edit-list">${d.timeline.map((t, i) => `<div class="v2-edit-row" data-v2-tl-idx="${i}">
      <input class="control v2-sm" data-tl-field="phase" value="${esc(t.phase)}" aria-label="阶段" />
      <input class="control v2-md" data-tl-field="title" value="${esc(t.title)}" aria-label="标题" />
      <input class="control v2-lg" data-tl-field="event" value="${esc(t.event)}" aria-label="事件内容" />
    </div>`).join("")}</div>
    <div class="v2-subhead"><h4>C. 线索依赖链</h4><button class="small-link" type="button" data-action="v2-add-clue">+ 新增线索</button></div>
    <div class="v2-edit-list">${d.clues.map((c, i) => `<div class="v2-edit-row" data-v2-clue-idx="${i}">
      <input class="control v2-sm" data-clue-field="source" value="${esc(c.source)}" aria-label="来源" />
      <input class="control v2-md" data-clue-field="find" value="${esc(c.find)}" aria-label="发现细节" />
      <input class="control v2-lg" data-clue-field="leadsTo" value="${esc(c.leadsTo)}" aria-label="推导结果" />
    </div>`).join("")}</div>
  </div>`;
}
