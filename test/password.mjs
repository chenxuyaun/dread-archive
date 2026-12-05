/**
 * password.mjs —— 改密码与服务器端重置。
 *
 * 项目没有邮件服务，「忘记密码」靠服务器上的 CLI 重置，所以两条路都要验：
 *   1. 已登录改密码：必须验旧密码；成功后踢掉其它设备，但自己这台不掉线
 *   2. 改完旧密码不能登录，新密码可以
 *   3. CLI 重置：不需要旧密码（那是给忘记密码的人用的），重置后全部会话失效
 *
 * 跑法：node test/password.mjs
 */

import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORT = 18901;
const BASE = `http://127.0.0.1:${PORT}`;
const DATA_DIR = mkdtempSync(join(tmpdir(), 'dread-pw-'));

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

const app = spawn(process.execPath, [join('server', 'server.mjs')], {
  stdio: 'inherit',
  env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', DATA_DIR, LLM_BASE_URL: '', LLM_KEY: '', IMAGE_BASE_URL: '', IMAGE_KEY: '' },
});
await waitFor('应用就绪', async () => (await fetch(`${BASE}/api/health`)).ok, 20000);

function client() {
  let cookie = '';
  return {
    get cookie() {
      return cookie;
    },
    async request(path, { method = 'GET', body = null } = {}) {
      const init = { method, headers: { Accept: 'application/json' } };
      if (cookie) init.headers.Cookie = cookie;
      if (body !== null) {
        init.headers['Content-Type'] = 'application/json';
        init.body = JSON.stringify(body);
      }
      const res = await fetch(`${BASE}${path}`, init);
      const set = res.headers.get('set-cookie');
      if (set) {
        const first = set.split(';')[0];
        cookie = first.endsWith('=') ? '' : first;
      }
      const text = await res.text();
      let json = null;
      try {
        json = JSON.parse(text);
      } catch {
        json = null;
      }
      return { status: res.status, json };
    },
  };
}

const OLD = 'old-pass-12345';
const NEW = 'new-pass-67890';

const tab = client(); // 设备 A
const phone = client(); // 设备 B

console.log('== 两个设备登录同一账号 ==');
{
  const reg = await tab.request('/api/auth/register', { method: 'POST', body: { username: 'pwuser', password: OLD } });
  check('注册成功', reg.json?.ok === true, JSON.stringify(reg.json).slice(0, 100));

  const login2 = await phone.request('/api/auth/login', { method: 'POST', body: { username: 'pwuser', password: OLD } });
  check('第二台设备登录成功', login2.json?.ok === true);

  const me2 = await phone.request('/api/auth/me');
  check('第二台设备有会话', me2.json?.user?.username === 'pwuser');
}

console.log('== 改密码的守卫 ==');
{
  const wrong = await tab.request('/api/auth/password', { method: 'POST', body: { currentPassword: 'not-the-password', newPassword: NEW } });
  check('旧密码不对被拒', wrong.status === 400 && /当前密码/.test(wrong.json?.message || ''), wrong.json?.message);

  const same = await tab.request('/api/auth/password', { method: 'POST', body: { currentPassword: OLD, newPassword: OLD } });
  check('新旧密码相同被拒', same.status === 400, same.json?.message);

  const weak = await tab.request('/api/auth/password', { method: 'POST', body: { currentPassword: OLD, newPassword: '123' } });
  check('新密码太短被拒', weak.status === 400 && /8/.test(weak.json?.message || ''), weak.json?.message);

  const anonymous = await client().request('/api/auth/password', { method: 'POST', body: { currentPassword: OLD, newPassword: NEW } });
  check('未登录不能改密码', anonymous.status === 401, String(anonymous.status));
}

console.log('== 改密码成功 ==');
{
  const ok = await tab.request('/api/auth/password', { method: 'POST', body: { currentPassword: OLD, newPassword: NEW } });
  check('改密码成功', ok.json?.ok === true, JSON.stringify(ok.json).slice(0, 120));
  check('吊销了其它设备的会话', Number(ok.json?.revokedSessions) >= 1, String(ok.json?.revokedSessions));

  const meTab = await tab.request('/api/auth/me');
  check('当前设备仍然在线', meTab.json?.user?.username === 'pwuser', JSON.stringify(meTab.json).slice(0, 100));

  const mePhone = await phone.request('/api/auth/me');
  check('另一台设备被踢下线', mePhone.json?.user === null, JSON.stringify(mePhone.json).slice(0, 100));
}

console.log('== 新旧密码 ==');
{
  const oldLogin = await client().request('/api/auth/login', { method: 'POST', body: { username: 'pwuser', password: OLD } });
  check('旧密码不能再登录', oldLogin.status === 401, String(oldLogin.status));

  const newLogin = await client().request('/api/auth/login', { method: 'POST', body: { username: 'pwuser', password: NEW } });
  check('新密码能登录', newLogin.json?.ok === true, JSON.stringify(newLogin.json).slice(0, 100));
}

console.log('== 服务器端 CLI 重置（忘记密码的出路）==');
{
  const CLI_PASSWORD = 'cli-reset-9999';
  const tool = join('tools', 'reset-password.mjs');
  const result = spawnSync(process.execPath, [tool, 'pwuser'], {
    encoding: 'utf8',
    input: `${CLI_PASSWORD}\n${CLI_PASSWORD}\n`,
    env: { ...process.env, DATA_DIR, NODE_NO_WARNINGS: '1' },
  });
  check('CLI 执行成功', result.status === 0, `status=${result.status} ${(result.stderr || '').slice(0, 160)}`);
  check('CLI 输出确认信息', /已重置/.test(result.stdout || ''), (result.stdout || '').slice(-120));

  const meAfter = await tab.request('/api/auth/me');
  check('CLI 重置把在线会话也踢了', meAfter.json?.user === null, JSON.stringify(meAfter.json).slice(0, 100));

  const cliLogin = await client().request('/api/auth/login', { method: 'POST', body: { username: 'pwuser', password: CLI_PASSWORD } });
  check('用 CLI 设的密码能登录', cliLogin.json?.ok === true, JSON.stringify(cliLogin.json).slice(0, 100));

  const prevLogin = await client().request('/api/auth/login', { method: 'POST', body: { username: 'pwuser', password: NEW } });
  check('CLI 重置后旧密码失效', prevLogin.status === 401, String(prevLogin.status));
}

console.log('== CLI 的坏输入 ==');
{
  const tool = join('tools', 'reset-password.mjs');
  const noUser = spawnSync(process.execPath, [tool], { encoding: 'utf8', input: '', env: { ...process.env, DATA_DIR, NODE_NO_WARNINGS: '1' } });
  check('不带用户名直接报错退出', noUser.status !== 0, String(noUser.status));

  const unknown = spawnSync(process.execPath, [tool, 'nobody-here'], { encoding: 'utf8', input: 'x\nx\n', env: { ...process.env, DATA_DIR, NODE_NO_WARNINGS: '1' } });
  check('不存在的用户报错退出', unknown.status !== 0 && /找不到用户/.test(unknown.stderr + unknown.stdout), (unknown.stderr || '').slice(0, 100));

  const mismatch = spawnSync(process.execPath, [tool, 'pwuser'], {
    encoding: 'utf8',
    input: 'aaaaaaaaaa\nbbbbbbbbbb\n',
    env: { ...process.env, DATA_DIR, NODE_NO_WARNINGS: '1' },
  });
  check('两次输入不一致会中止', mismatch.status !== 0 && /不一致/.test(mismatch.stderr || ''), (mismatch.stderr || '').slice(0, 100));
}

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);

app.kill();
await sleep(400);
try {
  rmSync(DATA_DIR, { recursive: true, force: true });
} catch {
  /* ignore */
}
process.exitCode = fail === 0 ? 0 : 1;
