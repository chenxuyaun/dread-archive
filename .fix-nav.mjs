import { readFileSync, writeFileSync } from 'node:fs';

const path = 'src/app.js';
let text = readFileSync(path, 'utf8');
const eol = text.includes('\r\n') ? '\r\n' : '\n';
const L = (...lines) => lines.join(eol);

function replaceOnce(label, from, to) {
  if (!text.includes(from)) throw new Error(`锚点未匹配：${label}`);
  text = text.replace(from, to);
  console.log(`✓ ${label}`);
}

/* 1. consoleFeed 增加 history：切页面回来要能把已经流出来的内容接上 */
replaceOnce(
  'consoleFeed 加 history',
  '  maxBlocks: 400,\n  open: true,\n};'.split('\n').join(eol),
  L(
    '  maxBlocks: 400,',
    '  open: true,',
    '  // 切到别的页面时 DOM 会被重建，但请求还在跑。',
    '  // 把已经写过的操作留一份，回来时原样重放，用户看到的是"接上"而不是"重新开始"。',
    '  history: [],',
    '};'
  )
);

/* 2. consoleEnqueue 顺手记进 history（有上限，别无限涨） */
replaceOnce(
  'consoleEnqueue 记 history',
  L(
    '/** 把一条操作排进队列，由 rAF 统一写 DOM */',
    'function consoleEnqueue(op) {',
    '  if (!consoleFeed.open) return;',
    '  consoleFeed.queued.push(op);',
    '  if (!consoleFeed.raf) consoleFeed.raf = requestAnimationFrame(flushConsole);',
    '}'
  ),
  L(
    '/** 把一条操作排进队列，由 rAF 统一写 DOM */',
    'function consoleEnqueue(op) {',
    '  if (!consoleFeed.open) return;',
    '  consoleFeed.queued.push(op);',
    '  consoleFeed.history.push(op);',
    '  // 只留最近若干条：历史是给"切回来重放"用的，不是日志归档',
    '  if (consoleFeed.history.length > 600) {',
    '    consoleFeed.history.splice(0, consoleFeed.history.length - 600);',
    '  }',
    '  if (!consoleFeed.raf) consoleFeed.raf = requestAnimationFrame(flushConsole);',
    '}'
  )
);

/* 3. flushConsole 拆出 renderOps，重放时复用同一套渲染 */
replaceOnce(
  'flushConsole 支持传入待渲染操作',
  L(
    'function flushConsole() {',
    '  consoleFeed.raf = 0;',
    '  const body = consoleBody();',
    '  const queued = consoleFeed.queued;',
    '  consoleFeed.queued = [];',
    '  if (!body || !queued.length) return;'
  ),
  L(
    'function flushConsole() {',
    '  consoleFeed.raf = 0;',
    '  const queued = consoleFeed.queued;',
    '  consoleFeed.queued = [];',
    '  renderConsoleOps(queued);',
    '}',
    '',
    '/** 把一批操作写进控制台 DOM；重放历史时也走这里，保证两边长得一样 */',
    'function renderConsoleOps(queued) {',
    '  const body = consoleBody();',
    '  if (!body || !queued.length) return;'
  )
);

/* 4. openConsole 开新一轮时清空历史 */
replaceOnce(
  'openConsole 清空历史',
  L(
    '  const stages = document.querySelector("#console-stages");',
    '  if (stages) stages.innerHTML = "";',
    '  consoleFeed.queued = [];'
  ),
  L(
    '  const stages = document.querySelector("#console-stages");',
    '  if (stages) stages.innerHTML = "";',
    '  consoleFeed.queued = [];',
    '  consoleFeed.history = [];'
  )
);

/* 5. 重放函数 + 回到工作台时的状态恢复 */
replaceOnce(
  '加 replayConsole 与 restoreGenerationUi',
  L(
    'function consoleLog(text, level = "info") {',
    '  consoleEnqueue({ kind: "log", text, level });',
    '}'
  ),
  L(
    '/** 把历史重画一遍：切走再回来时，控制台要接上而不是空着 */',
    'function replayConsole() {',
    '  const body = consoleBody();',
    '  if (!body) return;',
    '  body.textContent = "";',
    '  if (!consoleFeed.history.length) return;',
    '  renderConsoleOps(consoleFeed.history.slice());',
    '}',
    '',
    '/**',
    ' * 回到工作台时把生成状态接回来。',
    ' *',
    ' * 背景：生成请求是全局的（一个 inflight），但控制台和按钮是页面局部的。',
    ' * 用户切到别的页面时 DOM 被重建，请求还在跑——不恢复的话，',
    ' * 他看到的是一份空白的控制台，点按钮又被 inflight 静默挡住，',
    ' * 表现就是"点了没反应"。',
    ' */',
    'function restoreGenerationUi() {',
    '  const button = document.querySelector("#generate-button");',
    '  if (!button) return;',
    '',
    '  if (inflight) {',
    '    const box = document.querySelector("#build-console");',
    '    if (box) {',
    '      box.hidden = false;',
    '      box.dataset.collapsed = "false";',
    '    }',
    '    replayConsole();',
    '    const startedAt = consoleFeed.startedAt;',
    '    const elapsed = startedAt ? Math.round((performance.now() - startedAt) / 1000) : 0;',
    '    setGenerating(',
    '      true,',
    '      elapsed',
    '        ? `上一次生成还在进行（已 ${elapsed} 秒），等它结束或点「取消」。`',
    '        : "上一次生成还在进行，等它结束或点「取消」。"',
    '    );',
    '    // 计时器在切页面时可能已被 stop，接回来',
    '    if (startedAt && !consoleFeed.timer) {',
    '      consoleFeed.timer = window.setInterval(() => {',
    '        const el = consoleTimerEl();',
    '        if (el) el.textContent = `${((performance.now() - consoleFeed.startedAt) / 1000).toFixed(1)}s`;',
    '      }, 100);',
    '    }',
    '    return;',
    '  }',
    '',
    '  // 不在生成中：如果离开期间已经生成完，回来时告诉用户结果在哪',
    '  if (lastFinishedTitle && !lastFinishedShown) {',
    '    lastFinishedShown = true;',
    '    showToast(`上次生成已完成：${lastFinishedTitle}，已存进「我的副本」。`);',
    '  }',
    '}',
    '',
    'function consoleLog(text, level = "info") {',
    '  consoleEnqueue({ kind: "log", text, level });',
    '}'
  )
);

/* 6. 离开期间生成完成：记下标题，回来提示 */
replaceOnce(
  '记录离开期间完成的结果',
  'let inflight = null;',
  L(
    'let inflight = null;',
    '// 用户可能切到别的页面等结果；记住"上一次在后台生成完的标题"',
    'let lastFinishedTitle = "";',
    'let lastFinishedShown = false;'
  )
);

writeFileSync(path, text, 'utf8');
console.log('第 1 步完成');
