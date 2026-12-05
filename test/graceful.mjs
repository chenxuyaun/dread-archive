/**
 * graceful.mjs —— 验证「重启不掐断进行中的生成」。
 *
 * 背景：2026-12-05 用户点生成时正好赶上部署重启，收到了 502
 * （nginx 日志：upstream prematurely closed connection）。
 * 修复办法是服务端收到 SIGTERM 后停止接受新请求、把手上的请求做完再退，
 * 外加 systemd 的 TimeoutStopSec 给足时间。
 *
 * 这个脚本用「慢速假上游」复现那个场景：
 *   1. 起假上游，响应延迟 3 秒
 *   2. 起应用
 *   3. 发一个生成请求
 *   4. 请求还在跑的时候给应用发 SIGTERM
 *   5. 断言：那个请求仍然拿到 200 和完整结果，而不是被切断
 *
 * 跑法：node test/graceful.mjs
 *
 * ⚠️ 只能在 Linux 上跑。Windows 没有真正的信号，Node 的
 * child.kill('SIGTERM') 实际是 TerminateProcess（等于 SIGKILL），
 * 优雅关停的代码路径根本不会执行，测出来的失败是假阳性。
 * 部署环境是 Linux，所以这个用例放到服务器上跑。
 */

import { spawn } from 'node:child_process';
import { join } from 'node:path';

if (process.platform === 'win32') {
  console.log('跳过：Windows 不提供真正的 SIGTERM，该用例只能在 Linux 上验证。');
  console.log('部署后请在服务器上跑：node test/graceful.mjs');
  process.exit(0);
}

const MOCK_PORT = 18811;
const APP_PORT = 18812;
const MOCK_DELAY_MS = 3000;

let pass = 0;
let fail = 0;
function check(name, ok, detail = '') {
  if (ok) {
    pass += 1;
    console.log(`  ✓ ${name}`);
  } else {
    fail += 1;
    console.log(`  ✗ ${name}${detail ? ` —— ${detail}` : ''}`);
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(label, fn, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  let last;
  while (Date.now() < deadline) {
    try {
      last = await fn();
      if (last) return last;
    } catch (error) {
      last = error;
    }
    await sleep(150);
  }
  throw new Error(`等待超时：${label}（${String(last).slice(0, 120)}）`);
}

const mock = spawn(process.execPath, [join('test', 'mock-upstream.mjs'), String(MOCK_PORT), String(MOCK_DELAY_MS)], {
  stdio: 'inherit',
});

await waitFor('假上游就绪', async () => {
  const res = await fetch(`http://127.0.0.1:${MOCK_PORT}/v1/models`);
  return res.status === 404 || res.ok;
});

const app = spawn(process.execPath, [join('server', 'server.mjs')], {
  stdio: 'inherit',
  env: {
    ...process.env,
    LLM_BASE_URL: `http://127.0.0.1:${MOCK_PORT}/v1`,
    LLM_KEY: 'graceful-test-key',
    LLM_MODEL: 'mock-model',
    PORT: String(APP_PORT),
    HOST: '127.0.0.1',
    RETRIES: '0',
    DAILY_CAP: '100',
    RATE_PER_IP: '100',
  },
});

await waitFor('应用就绪', async () => (await fetch(`http://127.0.0.1:${APP_PORT}/api/health`)).ok);

let exited = false;
let exitCode = null;
app.on('exit', (code, signal) => {
  exited = true;
  exitCode = { code, signal };
});

console.log('== 请求进行中发送 SIGTERM ==');
{
  // 不 await：先让请求跑起来
  const pending = fetch(`http://127.0.0.1:${APP_PORT}/api/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      dimension: '现实层',
      difficulty: '微恐',
      place: '钟楼废墟',
      fear: '时间与因果',
      task: '寻找遗失的钥匙',
      type: '恐怖探索',
      size: '中型副本',
      style: '中式恐怖',
    }),
  });

  // 等请求确实进到上游（假上游要 3 秒才回）
  await sleep(700);
  check('请求已发出且服务仍在跑', !exited);

  app.kill('SIGTERM');
  console.log('  → 已发送 SIGTERM');

  let res;
  let body;
  try {
    res = await pending;
    body = await res.json();
  } catch (error) {
    check('进行中的请求没有被切断', false, String(error?.message || error));
    mock.kill();
    process.exitCode = 1;
    process.exit();
  }

  check('请求仍返回 200', res.status === 200, String(res.status));
  check('拿到了完整结果', body?.ok === true && Boolean(body?.record?.title), JSON.stringify(body).slice(0, 120));

  // 收尾后进程应当自己退出（server.close 回调里 process.exit(0)）
  await waitFor('进程在完成后退出', () => exited, 10000).catch(() => {});
  check('进程在请求做完后退出', exited, JSON.stringify(exitCode));
  check('退出码是 0（正常关停）', exitCode?.code === 0, JSON.stringify(exitCode));
}

console.log('== 关停后不再接新请求 ==');
{
  let refused = false;
  try {
    await fetch(`http://127.0.0.1:${APP_PORT}/api/health`, { signal: AbortSignal.timeout(2000) });
  } catch {
    refused = true;
  }
  check('端口已不再响应', refused);
}

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);

mock.kill();
await sleep(200);
process.exitCode = fail === 0 ? 0 : 1;
