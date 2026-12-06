/**
 * 北京时区的「今天」是哪一天。
 *
 * 抽成独立模块的理由：这是每日副本、每日额度、每日战况共用的口径。
 * 三处各写一遍迟早漂移，而且这种函数没法在 server.mjs 里单独测
 * （一 import 就会想起整个服务器）。
 *
 * 为什么用固定 +8 而不是 Intl：中国自 1991 年起不实行夏令时，
 * +8 是常量偏移，比依赖运行时 ICU 数据更稳，也更快。
 * 前端用 Intl 是因为浏览器里没有更简单可靠的办法，两者结果必须一致。
 */
export function beijingDayKey(now = Date.now()) {
  const ms = typeof now === 'number' ? now : now instanceof Date ? now.getTime() : Number(now);
  if (!Number.isFinite(ms)) throw new TypeError('beijingDayKey 需要一个有效时间');
  return new Date(ms + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

/** 距离下一个北京零点还有多少毫秒（前端用来定时刷新每日战况） */
export function msUntilNextBeijingMidnight(now = Date.now()) {
  const ms = typeof now === 'number' ? now : now instanceof Date ? now.getTime() : Number(now);
  const shifted = ms + 8 * 3600 * 1000;
  const dayMs = 24 * 3600 * 1000;
  const next = (Math.floor(shifted / dayMs) + 1) * dayMs;
  return next - shifted;
}

/**
 * 北京时间的「今天第几分钟」（0-1439）。
 *
 * 用来处理跨零点的宽限：23:58 开局的每日副本，00:01 结算时属于昨天，
 * 直接拒掉会让玩家白玩一局。给零点后 10 分钟宽限。
 */
export function beijingMinuteOfDay(now = Date.now()) {
  const ms = typeof now === 'number' ? now : now instanceof Date ? now.getTime() : Number(now);
  if (!Number.isFinite(ms)) throw new TypeError('beijingMinuteOfDay 需要一个有效时间');
  const shifted = ms + 8 * 3600 * 1000;
  return Math.floor((shifted % (24 * 3600 * 1000)) / 60000);
}
