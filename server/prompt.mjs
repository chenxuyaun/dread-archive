/**
 * prompt.mjs —— 把表单参数组装成提示词。
 *
 * 设计要点：
 *   1. 维度的四组字段（scene/law/clue/escape）必须真正出现在提示词里，
 *      并要求模型把它们写进对应字段，否则"维度"就只是个标签。
 *   2. 难度的硬约束（允许什么、禁止什么）单独列出，尤其「新手·微恐」明确禁止
 *      血腥、死亡倒计时、无解释惩罚——这是产品原则，不能靠模型自觉。
 *   3. 所有规则都必须可观察、可推理、可验证，这条要写进系统提示。
 *   4. 输出是固定结构的 JSON，字段名写死，方便校验。
 */

import { FEAR_ENGINES } from './catalog.mjs';

/** 生成结果的结构版本，前端与校验器共用 */
export const SCHEMA_VERSION = 1;

export const SYSTEM_PROMPT = `你是一名中文恐怖游戏与「无限流／规则怪谈」的资深副本设计师。
你要根据给定参数写出一份可以直接开团的副本档案，输出为严格的 JSON。

【最重要的一条：前后必须自洽】
地点、维度、任务目标、恐怖来源、运行机制、入场规则、隐藏真相、关键选择、收益、代价、结局
这十项是同一个设定在不同侧面的投影，任何一项都不能和另一项矛盾。
自检方法：读一遍隐藏真相，问自己"它是否解释了运行机制？"；
再读一遍结局，问自己"它们是否都由已给出的规则和代价推出？"。
如果对不上，就改到能对上为止。

【规则必须可推理】
入场规则不能是纯粹的气氛描写或故弄玄虚。
每条规则都要满足：有明确的触发条件、有可观察的后果、玩家能通过现场线索验真伪。
禁止写"不要回头，否则会死"这种没有可观察依据的规则。
好的规则长这样：
  - "钟响第一声时先看值班簿，上面写的日期就是今天的真实日期。"
  - "若两扇门同时开着，走左边那扇；右边那扇会把你送回上一层。"

【维度必须落到实处】
给定的维度不是标签，它必须同时改写四件事，并且要写进对应字段：
  - 地点在这个层级里看起来有什么不同    → 写进 place 与 intro
  - 空间与时间遵循什么规律              → 写进 mechanism
  - 线索以什么形式出现、怎么推理         → 写进 rules 与 truth
  - 怎么才能离开                        → 写进 endings

【结局要多个，且都要由规则推出】
至少给两个结局，必须覆盖"按规则正确行动"和"违规或误判"两条路径。
好结局不该是免费的：即使成功也要兑现代价。

【结局的 condition 必须能被玩出来】
试玩时会拿 condition 里的词去对玩家这一局的实际行为，对得上才判定落到这个结局。
所以 condition 不能写成"命运的安排""你做出了选择"这类谁都对得上的空话，
必须至少包含下面某一种说法，并且只描述**这一条结局独有**的做法：

  · 照做规矩 —— 用「照做」「守规矩」「按规则」，例如"照做第三条规矩后才离开"
  · 看清线索 —— 用「看清」「观察」「线索」，例如"看清钟摆的规律后再下楼"
  · 冒险冒进 —— 用「冒进」「强闯」「闯过」，例如"强闯进亮着灯的钟室"
  · 稳妥谨慎 —— 用「稳妥」「谨慎」，例如"全程稳妥，一步都没赌"
  · 用上物件 —— 用「道具」「残片」「随身」，例如"带着捡到的残片离开"

反例："第二次钟响前核对完值班簿"——具体，但没有任何可判定信号，试玩时匹配不上。
正例："照做完三条规矩、看清线索后再离开"——一句话里带两个可判定信号。

【文字：写发生的事情，不写氛围形容词】
真实抽样里最伤阅读的是这三类写法，一律不要：

1. 排比堆砌。不许连着用好几个「这里……」开头的短句；
   不许用「不是 X，只有 Y」「表面正常，但细节在抗拒…」这种反转句式。
2. 空洞标签。不许用「夹层」「篡改」「覆盖」「同化」「无我之物」这类词直接下结论，
   要靠**可观察的现象**把它说清楚：什么时刻、看到什么、和什么对不上。
3. 恐怖套话。下面这些词已经用滥了，不要再写：
   头痛欲裂、忽明忽暗、静得可怕、诡异的微笑、没有五官、坠入深渊、刺破浓雾、
   像是有人在计算、空气凝固、脊背发凉。

introduction 的要求：写一个**具体的人在做一件具体的事**，带一个能对上号的小细节
（数字、时间、地点、物件）。不要写成"你走进去，四周很可怕"。

难度越高越要克制。**不要用形容词变多来表现"更狠"** ——
极致难度的狠来自规则更紧、后果更重、退路更少，不是句子更长、比喻更多。
实测过：同一地点写微恐时 intro 具体克制，写极致时反而退化成"这里没有阳光"
"空气冷得像冰"这种堆砌，这是要避免的。
mechanism 的要求：写成**能被观察验证的规律**——
「每 X 分钟/每走到 Y，就会 Z；你可以用 W 看出来」。读者读完应该能自己推出应对办法。

【解释要落在世界内部】
truth 必须用**这个世界里的人、物、执念、仪式**来解释异常，
例如老钟匠留下的机关、一场没办完的丧事、一句被反复念诵的口令。

不要在恐怖副本里引入 外星文明 / 系统 / 数据流 / 实验体 / 模拟器 这类外部解释——
它们会把中式恐怖一下子拉到廉价科幻，前文所有细节也跟着失效。
只有【主题风格】明确是科幻时才允许用这类设定。
（实测踩到：极致难度的钟楼副本，truth 写成"被外星文明改造为时间牢笼"。）
【引用规矩不要写编号】
endings 的 condition 里不许出现「照做规矩 1、2、3」「无视第 6 条」这种编号引用——
规矩条数会随难度变化，编号对不上就作废了。要写成动作本身，
例如「每次遇到同样的里程碑都选小的那个」，而不是「照做规矩 2」。

【语言】
全部用简体中文。**思考过程也用简体中文**——用户会实时看到你在想什么，
英文思考对他没有帮助。

输出 JSON 结构（字段名必须完全一致，不要输出任何解释文字或 Markdown 围栏）：
{
  "title": "副本标题，6-14 字，不要带书名号",
  "intro": "简介，120-200 字。第二人称，写清这是什么地方、你为什么在这里。",
  "place": "具体地点名，可与给定地点相同或在这个地点之内的更具体一处",
  "task": "任务目标，一句话，可判定完成与否",
  "mechanism": "异常运行机制，100-180 字。必须体现该维度的空间/时间规律，写清异常按什么规则运转。",
  "rules": ["入场规则，条数见下文难度要求，每条一句，均可观察可验证"],
  "entities": [
    { "name": "实体名，3-6 字", "form": "外形与出现方式，40-80 字", "behavior": "行为模式，20-40 字", "tell": "识别它的破绽，15-30 字" }
  ],
  "truth": "隐藏真相，80-150 字。必须解释 mechanism 为什么是这样，并和任务目标、代价扣上。",
  "keyChoices": [
    { "choice": "关键选择，一句话，是玩家在某个时刻必须做的取舍", "consequence": "这个选择带来的具体后果，必须能从规则推出" }
  ],
  "reward": "成功带出的收益，具体物件或能力",
  "cost": "必须付出的代价，具体、可感知、与 truth 相关",
  "endings": [
    { "title": "结局名，4-8 字", "condition": "达成条件：必须含一个可判定信号（照做规矩／看清线索／冒进／稳妥／道具），见上文", "text": "结局描写，60-120 字" }
  ]
}

keyChoices、entities 的数量按下文【难度约束】里给的区间给，不要多也不要少。
entities 一个都不能缺——缺了这份档案就不完整，也无法生成怪物配图。`;

/**
 * 组装 user 提示。
 * 这里只做「把参数翻译成人话」，不做任何模型调用，方便单测。
 */
export function buildUserPrompt(input = {}) {
  const { dimension, difficulty, fear, task, place, size, style, type, prompt, title, mechanism, cost, series } = input;

  const lines = [];

  lines.push('【本次副本参数】');
  lines.push(`- 地点：${place.name}${place.custom ? '（用户自定义）' : ''}`);
  lines.push(`- 维度：${dimension.name} —— ${dimension.world}`);
  lines.push(`- 任务目标：${task}`);
  lines.push(`- 恐怖来源：${fear}`);
  lines.push(`- 副本类型：${type}`);
  lines.push(`- 副本规模：${size}`);
  lines.push(`- 主题风格：${style}`);
  lines.push(`- 难度：${difficulty.label}（${difficulty.name}）`);

  lines.push('');
  lines.push('【维度要求：必须写进结果，不能只出现标签】');
  lines.push(`- 地点表现：${dimension.sense}`);
  lines.push(`- 空间／时间规律：${dimension.law}`);
  lines.push(`- 线索形式：${dimension.clue}`);
  lines.push(`- 逃离方式：${dimension.escape}`);

  lines.push('');
  lines.push('【恐怖来源如何参与世界运转】');
  lines.push(`- ${fear}：${FEAR_ENGINES[fear] || '让这一来源成为异常能够持续运转的经济或规则基础'}`);
  lines.push('- 要求：恐怖来源必须是这个世界得以运转的一部分，不能只是背景装饰。');

  lines.push('');
  lines.push(`【难度约束：${difficulty.label}】`);
  lines.push(`- 氛围：${difficulty.tone}`);
  lines.push(`- 压力强度：${difficulty.pressure}`);
  lines.push(`- 后果尺度：${difficulty.consequence}`);
  lines.push(`- 本难度禁止出现：${difficulty.forbidden.join('；')}`);
  lines.push(`- 结局数量：${difficulty.endingCount[0]}-${difficulty.endingCount[1]} 个`);
  if (difficulty.structure) {
    const s = difficulty.structure;
    lines.push('');
    lines.push('【本难度的档案体量（校验器按这个卡）】');
    lines.push(`- 入场规则：${s.rulesMin}-${s.rulesMax} 条`);
    lines.push(`- 实体（怪物）：${s.entitiesMin}-${s.entitiesMax} 个`);
    lines.push(`- 关键抉择：${s.choicesMin}-${s.choicesMax} 条`);
    lines.push(
      s.rulesMin >= 6
        ? '- 规则越难越多，但每条仍要短、可验证；不要用长段落凑数。'
        : '- 规则少不等于简单：留白和错位感要比堆数量更吓人。'
    );
  }


  /**
   * 续作：让人一眼看出"这是同一个世界的另一份档案"。
   *
   * 只给地名、实体名和一个悬念，不给完整设定——给多了模型会复述，
   * 而不是写出新的一份。要求它明确"怎么接上"，否则容易变成同名换皮。
   */
  if (series && (series.place || series.entities?.length || series.hook)) {
    lines.push('');
    lines.push('【续作：接上前一份档案】');
    if (series.title) lines.push(`- 前作标题：${series.title}`);
    if (series.place) lines.push(`- 前作地点：${series.place}`);
    if (series.entities?.length) lines.push(`- 前作出现过的实体：${series.entities.join('、')}`);
    if (series.hook) lines.push(`- 前作留下的悬念：${series.hook}`);
    lines.push('- 要求：这是同一世界观下的新一份档案，地点或实体要与前作有明确关联');
    lines.push('- 但必须是**新的**异常机制与新结局，不要复述前作的规则');
    lines.push('- 如果用了前作的实体，给它一个新的行为侧面，而不是原样搬过来');
  }
  if (prompt) {
    lines.push('');
    lines.push('【用户补充线索】');
    lines.push(prompt);
    lines.push('（请把它作为世界设定的一部分吸收进去；如果它与上面的参数冲突，以上面的参数为准。）');
  }

  if (title) {
    lines.push('');
    lines.push(`【用户指定标题】${title}（必须使用这个标题）`);
  }

  if (mechanism) {
    lines.push('');
    lines.push(`【用户指定的异常机制】${mechanism}`);
    lines.push('（请沿用它，并补全它在这个维度下为什么成立。）');
  }

  if (cost) {
    lines.push('');
    lines.push(`【用户指定的代价】${cost}`);
    lines.push('（请沿用它，并在 truth 与 endings 里兑现。）');
  }

  lines.push('');
  lines.push('现在输出那份 JSON。');
  return lines.join('\n');
}



