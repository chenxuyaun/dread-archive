/**
 * play-config.mjs —— 试玩的数值配置。
 *
 * 单独拆出来是为了让数值一目了然、也方便测试直接引用同一份常量，
 * 避免"引擎里写 10、测试里写 8"这种对不上的情况。
 */

/** 全局资源默认值 */
export const RESOURCE_DEFAULTS = {
  /** 回合数：等于你能撑过几个场面 */
  time: 10,
  /** 线索上限 */
  clueMax: 6,
  /** 赢得好结局需要的线索数 */
  clueForBest: 4,
  /** 规则判定站得住所需的线索数 */
  clueForRuleCheck: 2,
};

/**
 * 不同难度的初始理智。
 * 越难容错越低：极致难度下强闯两次就崩。
 */
export const DIFFICULTY_SANITY = {
  '微恐': 10,
  '惊悚': 8,
  '阴沉': 6,
  '极致': 5,
};
