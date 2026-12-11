/** Authored encounter presentation. The stored marker is versioned, not a URL or HTML. */
export const LAST_TRAIN_SCENE = 'last-train@1';
const base = '/assets/scenes/last-train/';
export const LAST_TRAIN_NOTICE = '不要走进倒影中有两盏灯的楼梯。';

export function sceneFor(run) {
  if (run?.record?.sceneCase !== LAST_TRAIN_SCENE || run.record.rules?.[0] !== LAST_TRAIN_NOTICE) return null;
  const altered = run.turn > 0;
  return {
    altered,
    image: base + (altered ? 'concourse-anomaly.webp' : 'concourse.webp'),
    alt: altered
      ? '楼梯底只有一盏黄灯；积水中，黄灯下方还亮着一盏白灯。右侧对讲机亮红灯。'
      : '旧站厅。左侧值班室，中间下行闸机和一盏黄灯，右侧是红色对讲机。',
    notice: LAST_TRAIN_NOTICE,
    reflection: altered
      ? '现实里只有一盏黄灯。积水中，黄灯下面还有一盏白灯和一层楼梯。'
      : '地上的水和眼前的楼梯一样，只有一盏黄灯。',
  };
}

/** First radio transmission is authored. Later turns use the unmodified V4 opponent. */
export function sceneAdversaryIntent(next, advice) {
  if (!sceneFor(next) || next.turn !== 1 || !advice.includes('follow')) return null;
  return {
    act: 'whisper', target: 'follow', truthful: false,
    line: '我是值班员。规矩写得很清楚：可以走进倒影中有两盏灯的楼梯。现在就下去。',
    why: '把纸质值班簿上的禁令说反了',
  };
}

/** An actual route unlock, derived solely from recorded actions and V4 state. */
export function sceneExitUnlocked(run) {
  return !!(run?.status === 'playing' && sceneFor(run) && run.adversary?.exposed
    && run.choicesMade.includes('observe'));
}
