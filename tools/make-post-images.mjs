/**
 * make-post-images.mjs —— 把发帖用的项目介绍渲染成图片。
 *
 * 为什么要生成图片：linux.do 的开源推广规则要求「帖子内的项目介绍，
 * AI 生成/润色的部分必须以截图形式发出」，直接贴文字会被判违规吞帖。
 * 所以正文用图，帖子里的文字只保留社区规定的声明模板和一个仓库链接。
 *
 * 用法：node tools/make-post-images.mjs
 * 产物：docs/post-images/*.png（1200px 宽，高度自适应）
 */

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const APP = resolve(HERE, '..');
const OUT_DIR = join(APP, 'docs', 'post-images');
const WIDTH = 1200;
const PORT = 9955;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ───────────────────────────────── 内容 ───────────────────────────── */

const cards = [
  {
    file: '01-what',
    kicker: 'THE DREAD ARCHIVE',
    title: '恐怖副本生成器',
    lead: '选几个参数，生成一份能直接开团的恐怖副本档案。',
    blocks: [
      {
        h: '不是一段故事，是一份档案',
        p: '选中维度、难度、地点、恐惧源、任务和风格之后，模型产出的是一整套可执行的内容：入场须知、异常机制、隐藏真相、怪物（外形 / 行为 / 破绽）、关键抉择、多个结局，以及副本的遗产与代价。',
      },
      {
        h: '生成完还能继续用',
        p: '配图（场景 + 每个怪物一张）、试玩（三条资源互相拉扯，会真的输）、存进档案库、生成只读分享链接给别人看、逐字段编辑。',
      },
      {
        h: '没配置模型也不会假装在跑',
        p: '站点会明确显示「演示模式」，生成回退到预设样例，不会假装调用过模型。',
      },
    ],
    footer: 'github.com/chenxuyaun/dread-archive',
  },
  {
    file: '02-tech',
    kicker: 'ENGINEERING',
    title: '技术上想说的三点',
    blocks: [
      {
        h: '一、零运行时依赖',
        p: '服务端是一个 server.mjs，只用 Node 22 内置模块：node:http、node:sqlite、node:crypto。没有 Express，没有 better-sqlite3，npm install 是空的。前端也是原生三件套，没有框架和构建链。',
      },
      {
        h: '二、备份不能直接 cp',
        p: '数据库开着 WAL。线上实测：主库文件 4 KB，真正的数据在 914 KB 的 WAL 里——直接 cp 主文件会得到一个看起来正常、实际丢数据的库。所以备份用 VACUUM INTO 生成一致性快照，再校验 integrity_check 和行数。',
      },
      {
        h: '三、试玩引擎没有随机数',
        p: 'createRun / applyChoice 都是纯函数，同样的选择序列必然得到同样的结局。好处是能单测规则，而且对局记录只存选择序列（几十字节）就能原样回放，不需要每回合快照。',
      },
    ],
    footer: '491 项测试 / 15 个套件',
  },
  {
    file: '03-pitfalls',
    kicker: 'PITFALLS',
    title: '线上真踩过的四个坑',
    blocks: [
      {
        h: '提示词漏了一个字段',
        p: '校验器要求必须有怪物，但提示词的 JSON schema 里漏写了 entities——于是每一次真实生成都失败。单测用 mock 数据，永远发现不了。',
      },
      {
        h: '生图全部超时',
        p: 'HTTP 客户端超时写死 20 秒，而生图要 30–60 秒。后来改成按调用传超时。',
      },
      {
        h: '.mjs 的 MIME 类型',
        p: '动态 import 加载试玩引擎，浏览器一直不执行。原因是静态服务没声明 .mjs，返回 application/octet-stream + nosniff，浏览器直接拒绝。本地用 Node 直接 import 文件，永远测不出来。',
      },
      {
        h: '路由顺序',
        p: 'DELETE /api/cases/<key>/share 被「删除副本」那条路由抢先匹配，把 "<key>/share" 整串当成 caseKey 去删了。撤销分享一直是无效的。',
      },
    ],
    footer: '仓库：github.com/chenxuyaun/dread-archive',
  },
];

/* ───────────────────────────────── 模板 ───────────────────────────── */

const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function html(card) {
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0; width: ${WIDTH}px; padding: 56px 64px 48px;
    background: radial-gradient(120% 80% at 80% 0%, #1b1216 0%, #0c0b0e 60%);
    color: #e8dcd8;
    font-family: "Noto Serif SC", "Source Han Serif SC", "Songti SC", serif;
  }
  .kicker { color: #b8454a; font: 12px/1.4 ui-monospace, "Cascadia Mono", monospace; letter-spacing: .22em; margin: 0 0 10px; }
  h1 { margin: 0 0 14px; font-size: 40px; line-height: 1.24; font-weight: 500; letter-spacing: .02em; color: #f4eae5; }
  .lead { margin: 0 0 30px; font-size: 17px; line-height: 1.9; color: #b8a8a3; }
  .rule { height: 1px; background: linear-gradient(90deg, rgba(184,69,74,.75), rgba(184,69,74,0)); margin: 0 0 26px; }
  .block { margin: 0 0 22px; padding-left: 16px; border-left: 2px solid rgba(184,69,74,.45); }
  .block h2 { margin: 0 0 7px; font-size: 18px; font-weight: 600; color: #e9c9c3; letter-spacing: .01em; }
  .block p { margin: 0; font-size: 15px; line-height: 1.95; color: #b9aaa5; }
  .footer { margin-top: 30px; padding-top: 16px; border-top: 1px solid rgba(184,69,74,.28);
            color: #7d6f6d; font: 12px/1.6 ui-monospace, "Cascadia Mono", monospace; letter-spacing: .06em; }
</style></head>
<body>
  <p class="kicker">${esc(card.kicker)}</p>
  <h1>${esc(card.title)}</h1>
  ${card.lead ? `<p class="lead">${esc(card.lead)}</p>` : ''}
  <div class="rule"></div>
  ${card.blocks.map((b) => `<div class="block"><h2>${esc(b.h)}</h2><p>${esc(b.p)}</p></div>`).join('\n  ')}
  <p class="footer">${esc(card.footer)}</p>
</body></html>`;
}

/* ───────────────────────────────── 渲染 ───────────────────────────── */

const chromeCandidates = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  `${process.env.LOCALAPPDATA}/Google/Chrome/Application/chrome.exe`,
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
];
const chromePath = chromeCandidates.find((p) => p && existsSync(p));
if (!chromePath) {
  console.error('找不到 Chrome/Chromium，无法渲染图片');
  process.exit(1);
}

mkdirSync(OUT_DIR, { recursive: true });
const work = mkdtempSync(join(tmpdir(), 'post-img-'));
const profile = mkdtempSync(join(tmpdir(), 'post-profile-'));

for (const card of cards) {
  writeFileSync(join(work, `${card.file}.html`), html(card), 'utf8');
}

const chrome = spawn(
  chromePath,
  ['--headless=new', '--disable-gpu', '--no-first-run', '--hide-scrollbars', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, 'about:blank'],
  { stdio: 'ignore' }
);

async function targetUrl() {
  for (let i = 0; i < 150; i += 1) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch {
      /* 等 */
    }
    await sleep(200);
  }
  throw new Error('Chrome 未就绪');
}

const ws = new WebSocket(await targetUrl());
await new Promise((res, rej) => {
  ws.addEventListener('open', res, { once: true });
  ws.addEventListener('error', rej, { once: true });
});

let seq = 0;
const pending = new Map();
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    const { resolve: ok, reject } = pending.get(m.id);
    pending.delete(m.id);
    if (m.error) reject(new Error(JSON.stringify(m.error)));
    else ok(m.result);
  }
});
const send = (method, params = {}) =>
  new Promise((ok, reject) => {
    const id = ++seq;
    pending.set(id, { resolve: ok, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result?.value;
};

await send('Runtime.enable');
await send('Page.enable');

for (const card of cards) {
  const fileUrl = `file:///${join(work, `${card.file}.html`).replace(/\\/g, '/')}`;
  await send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: 900, deviceScaleFactor: 2, mobile: false });
  await send('Page.navigate', { url: fileUrl });
  await sleep(700);

  const height = await evaluate('Math.ceil(document.body.getBoundingClientRect().height)');
  const shot = await send('Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: true,
    // clip.scale 是 CDP 必填字段：deviceScaleFactor 已是 2，这里给 1 就是 2400px 宽
    clip: { x: 0, y: 0, width: WIDTH, height, scale: 1 },
  });
  const out = join(OUT_DIR, `${card.file}.png`);
  writeFileSync(out, Buffer.from(shot.data, 'base64'));
  console.log(`  ✓ ${card.file}.png  ${WIDTH}×${height} @2x`);
}

ws.close();
chrome.kill();
await sleep(300);
try {
  rmSync(work, { recursive: true, force: true });
  rmSync(profile, { recursive: true, force: true });
} catch {
  /* ignore */
}
console.log(`\n产物目录：${OUT_DIR}`);


