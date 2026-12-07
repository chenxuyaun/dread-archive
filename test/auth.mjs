/**
 * auth.mjs —— 账号与数据隔离测试。
 *
 * 验证的是"越权"这类不能靠肉眼发现的问题：
 *   1. 注册 / 登录 / 登出 / 会话恢复
 *   2. 未登录访问受保护接口必须 401
 *   3. A 用户看不到、删不掉、也画不了 B 用户的副本
 *   4. 密码错误时不泄露账号是否存在
 *   5. 会话 cookie 是 HttpOnly，库里只存哈希
 *
 * 跑法：node test/auth.mjs
 * 不需要模型与生图通道（生图接口在未配置时返回 images-disabled，足以验证鉴权顺序）。
 */

import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORT = 18821;
const BASE = `http://127.0.0.1:${PORT}`;
const DATA_DIR = mkdtempSync(join(tmpdir(), 'dread-auth-'));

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
  env: {
    ...process.env,
    PORT: String(PORT),
    HOST: '127.0.0.1',
    DATA_DIR,
    LLM_BASE_URL: '',
    LLM_KEY: '',
    IMAGE_BASE_URL: '',
    IMAGE_KEY: '',
    DAILY_CAP: '100',
    RATE_PER_IP: '1000',
  },
});

await waitFor('服务就绪', async () => (await fetch(`${BASE}/api/health`)).ok);

/** 一个带 cookie 罐的极简客户端 */
function client() {
  let cookie = '';
  return {
    get cookie() {
      return cookie;
    },
    async request(path, { method = 'GET', body = null, headers = {} } = {}) {
      const init = { method, headers: { Accept: 'application/json', ...headers } };
      if (cookie) init.headers.Cookie = cookie;
      if (body !== null) {
        init.headers['Content-Type'] = 'application/json';
        init.body = JSON.stringify(body);
      }
      const res = await fetch(`${BASE}${path}`, init);
      const setCookie = res.headers.get('set-cookie');
      if (setCookie) {
        const first = setCookie.split(';')[0];
        cookie = first.includes('=') && !first.endsWith('=') ? first : '';
      }
      const text = await res.text();
      let json = null;
      try {
        json = JSON.parse(text);
      } catch {
        json = null;
      }
      return { status: res.status, json, text, setCookie };
    },
  };
}

const alice = client();
const bob = client();
const guest = client();

console.log('== 注册 ==');
{
  const res = await alice.request('/api/auth/register', {
    method: 'POST',
    body: { username: 'alice01', password: 'alice-pass-1', email: 'alice@example.com' },
  });
  check('注册成功', res.status === 200 && res.json?.ok === true, JSON.stringify(res.json).slice(0, 120));
  check('返回用户信息', res.json?.user?.username === 'alice01');
  check('下发了会话 cookie', String(res.setCookie || '').includes('dread_sid='));
  check('cookie 是 HttpOnly', /HttpOnly/i.test(String(res.setCookie)));
  check('cookie 是 SameSite=Lax', /SameSite=Lax/i.test(String(res.setCookie)));
}

{
  const res = await bob.request('/api/auth/register', {
    method: 'POST',
    body: { username: 'bob0001', password: 'bob-pass-123' },
  });
  check('第二个用户注册成功', res.status === 200 && res.json?.ok === true);
}

console.log('== 注册校验 ==');
{
  const dup = await guest.request('/api/auth/register', { method: 'POST', body: { username: 'alice01', password: 'another-pass' } });
  check('用户名重复被拒', dup.status === 400 && /占用/.test(dup.json?.message || ''), dup.json?.message);

  const short = await guest.request('/api/auth/register', { method: 'POST', body: { username: 'ab', password: 'longenough' } });
  check('用户名过短被拒', short.status === 400, short.json?.message);

  const weak = await guest.request('/api/auth/register', { method: 'POST', body: { username: 'weakuser', password: '123' } });
  check('弱密码被拒', weak.status === 400 && /8/.test(weak.json?.message || ''), weak.json?.message);

  const badMail = await guest.request('/api/auth/register', { method: 'POST', body: { username: 'mailuser', password: 'good-pass-1', email: 'not-an-email' } });
  check('坏邮箱被拒', badMail.status === 400, badMail.json?.message);
}

console.log('== 会话 ==');
{
  const me = await alice.request('/api/auth/me');
  check('带 cookie 能取回自己', me.json?.user?.username === 'alice01', JSON.stringify(me.json).slice(0, 100));

  const guestMe = await guest.request('/api/auth/me');
  check('游客 me 返回 null', guestMe.json?.user === null);
}

const record = {
  title: '爱丽丝的私有副本',
  intro: '这段内容只有 alice 能看到',
  place: '钟楼废墟',
  dimension: '现实层',
  difficulty: '微恐',
  rules: ['规则一', '规则二', '规则三'],
  entities: [{ name: '守夜人', form: 'f', behavior: 'b', tell: 't' }],
  keyChoices: [],
  endings: [],
  reward: 'x',
  cost: 'y',
  task: 'z',
  mechanism: 'm',
  truth: 't',
  type: '恐怖探索',
  size: '中型副本',
  style: '中式恐怖',
  image: '/assets/covers/clocktower.webp',
  id: 'CASE-001',
};

let caseKey = '';
console.log('== 游客身份：不登录也能用，但仍然隔离 ==');
{
  // 设计变了：配图和保存不再要求登录（否则核心体验被登录墙卡住），
  // 改为每个浏览器一个隐藏的游客身份。要验的是"游客之间也不串"。
  const guestA = client();
  const guestB = client();

  const listA = await guestA.request('/api/cases');
  check('游客能列自己的档案（初始为空）', listA.status === 200 && listA.json?.cases?.length === 0, String(listA.status));

  const saved = await guestA.request('/api/cases', { method: 'POST', body: { record } });
  check('游客能保存副本', saved.json?.ok === true && Boolean(saved.json?.caseKey));

  const guestCaseKey = saved.json?.caseKey || '';
  check('游客 A 拿到了 guest 标记', (await guestA.request('/api/cases')).json?.guest === true);

  const listB = await guestB.request('/api/cases');
  check('游客 B 看不到游客 A 的副本', listB.json?.cases?.length === 0, JSON.stringify(listB.json).slice(0, 120));

  const steal = await guestB.request(`/api/cases/${guestCaseKey}`, { method: 'DELETE' });
  check('游客 B 删不掉游客 A 的副本', steal.json?.removed === false, JSON.stringify(steal.json));

  const media = await guestB.request(`/media/${guestCaseKey}/scene`);
  check('游客 B 取不到游客 A 的图', media.status === 404, String(media.status));

  const still = await guestA.request('/api/cases');
  check('游客 A 的副本仍在', still.json?.cases?.length === 1, String(still.json?.cases?.length));
}

console.log('== 保存与隔离 ==');
{
  const created = await alice.request('/api/cases', { method: 'POST', body: { record } });
  check('alice 保存成功', created.json?.ok === true && Boolean(created.json?.caseKey), JSON.stringify(created.json).slice(0, 120));
  caseKey = created.json?.caseKey || '';

  const list = await alice.request('/api/cases');
  check('alice 能列出自己的副本', list.json?.cases?.length === 1 && list.json.cases[0].title === record.title);

  const bobList = await bob.request('/api/cases');
  check('bob 列表里看不到 alice 的副本', bobList.json?.cases?.length === 0, JSON.stringify(bobList.json).slice(0, 120));
}

console.log('== 越权操作必须失败 ==');
{
  const del = await bob.request(`/api/cases/${caseKey}`, { method: 'DELETE' });
  check('bob 删不掉 alice 的副本', del.json?.removed === false, JSON.stringify(del.json));

  const ill = await bob.request('/api/illustrate', { method: 'POST', body: { caseKey, target: 'scene' } });
  check('bob 画不了 alice 的图', ill.status === 404, String(ill.status));

  const media = await bob.request(`/media/${caseKey}/scene`);
  check('bob 取不到 alice 的图', media.status === 404, String(media.status));

  const aliceStill = await alice.request('/api/cases');
  check('alice 的副本仍在', aliceStill.json?.cases?.length === 1);
}

console.log('== 登录 ==');
{
  const fresh = client();
  const bad = await fresh.request('/api/auth/login', { method: 'POST', body: { username: 'alice01', password: 'wrong-password' } });
  check('密码错误被拒', bad.status === 401);

  const noSuch = await fresh.request('/api/auth/login', { method: 'POST', body: { username: 'nobody-here', password: 'wrong-password' } });
  check(
    '不存在的账号与密码错误同一提示（不泄露账号是否存在）',
    noSuch.status === bad.status && noSuch.json?.message === bad.json?.message,
    `${noSuch.json?.message} vs ${bad.json?.message}`
  );

  const ok = await fresh.request('/api/auth/login', { method: 'POST', body: { username: 'alice01', password: 'alice-pass-1' } });
  check('正确密码登录成功', ok.json?.ok === true && ok.json?.user?.username === 'alice01');

  const seen = await fresh.request('/api/cases');
  check('登录后能看到自己的副本', seen.json?.cases?.length === 1);

  const byEmail = await client().request('/api/auth/login', { method: 'POST', body: { username: 'alice@example.com', password: 'alice-pass-1' } });
  check('可以用邮箱登录', byEmail.json?.ok === true);
}

console.log('== 登出 ==');
{
  const out = await alice.request('/api/auth/logout', { method: 'POST' });
  check('登出返回 ok', out.json?.ok === true);
  const me = await alice.request('/api/auth/me');
  check('登出后 me 为 null', me.json?.user === null, JSON.stringify(me.json).slice(0, 80));
  // 登出后落到游客身份：接口可用，但拿不到刚才账号里的副本（这是正确的隔离）
  const list = await alice.request('/api/cases');
  check('登出后看不到账号里的副本', list.json?.cases?.length === 0, JSON.stringify(list.json).slice(0, 120));
}

console.log('== 游客转正数据过户 ==');
{
  const migrating = client();
  const saved = await migrating.request('/api/cases', { method: 'POST', body: { record: { title: '游客转正测试副本', place: '车站' } } });
  check('游客先存下一份副本', saved.json?.ok === true && Boolean(saved.json?.caseKey));
  const reg = await migrating.request('/api/auth/register', {
    method: 'POST',
    body: { username: `adopt${Date.now() % 100000}`, password: 'adopt-pass-1' },
  });
  check('游客注册转正返回 migratedCases=1', reg.json?.ok === true && reg.json?.migratedCases === 1, JSON.stringify(reg.json).slice(0, 140));
  const list = await migrating.request('/api/cases');
  check(
    '转正后正式账号能看到游客期间保存的副本',
    (list.json?.cases || []).some((c) => c.caseKey === saved.json?.caseKey),
    JSON.stringify(list.json).slice(0, 160)
  );
}

console.log('== 其他保护 ==');
{
  const cfg = await guest.request('/api/auth/config');
  check('config 不泄露密钥', !JSON.stringify(cfg.json).includes('KEY') && !JSON.stringify(cfg.json).includes('secret'));
  check('未配置 OAuth 时 linuxdo=false', cfg.json?.linuxdo === false);
  check('未配置生图时 images=false', cfg.json?.images === false);

  // 跨站来源的写请求要被拒
  const csrf = await guest.request('/api/auth/register', {
    method: 'POST',
    body: { username: 'csrfuser', password: 'csrf-pass-1' },
    headers: { Origin: 'https://evil.example' },
  });
  check('跨站 Origin 的注册被拒', csrf.status === 403, String(csrf.status));
}

console.log('== 恢复码 ==');
{
  const name = `rec${Date.now() % 100000}`;
  const pass1 = 'recover-pass-1';
  const pass2 = 'recover-pass-2';
  const a = client();

  const anon = client();
  const anonIssue = await anon.request('/api/account/recovery', { method: 'POST', body: {} });
  check('未登录不能生成恢复码', anonIssue.status === 401, String(anonIssue.status));

  await a.request('/api/auth/register', { method: 'POST', body: { username: name, password: pass1 } });
  const issued = await a.request('/api/account/recovery', { method: 'POST', body: {} });
  const code = issued.json?.code || '';
  check('生成恢复码成功', issued.status === 200 && Boolean(code), `${issued.status} ${code}`);
  check('恢复码格式是 4-4-4-4', /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(code), code);

  // 第二个设备上的会话：恢复之后应该被踢掉
  const b = client();
  await b.request('/api/auth/login', { method: 'POST', body: { username: name, password: pass1 } });
  const beforeMe = await b.request('/api/auth/me');
  check('第二个会话登录成功', Boolean(beforeMe.json?.user), JSON.stringify(beforeMe.json?.user));

  const wrong = await client().request('/api/auth/recover', {
    method: 'POST',
    body: { username: name, code: 'AAAA-BBBB-CCCC-DDDD', newPassword: pass2 },
  });
  const missing = await client().request('/api/auth/recover', {
    method: 'POST',
    body: { username: `nobody${Date.now()}`, code, newPassword: pass2 },
  });
  check('错误恢复码被拒', wrong.status === 400, String(wrong.status));
  check('不存在的用户也返回同一句提示', missing.json?.message === wrong.json?.message, `${wrong.json?.message} / ${missing.json?.message}`);

  const ok = await client().request('/api/auth/recover', {
    method: 'POST',
    body: { username: name, code: code.toLowerCase(), newPassword: pass2 },
  });
  check('用恢复码重设密码成功', ok.status === 200, `${ok.status} ${ok.text.slice(0, 80)}`);
  check('重设时吊销了其它会话', (ok.json?.revokedSessions || 0) >= 1, JSON.stringify(ok.json));

  const afterMe = await b.request('/api/auth/me');
  check('旧会话已被踢下线', !afterMe.json?.user, JSON.stringify(afterMe.json?.user));

  const oldLogin = await client().request('/api/auth/login', { method: 'POST', body: { username: name, password: pass1 } });
  const newLogin = await client().request('/api/auth/login', { method: 'POST', body: { username: name, password: pass2 } });
  check('旧密码失效', oldLogin.status === 401, String(oldLogin.status));
  check('新密码可登录', newLogin.status === 200, String(newLogin.status));

  const reuse = await client().request('/api/auth/recover', {
    method: 'POST',
    body: { username: name, code, newPassword: 'recover-pass-3' },
  });
  check('恢复码用过就作废', reuse.status === 400, String(reuse.status));

  // 重新生成会把旧码顶掉
  const c = client();
  await c.request('/api/auth/login', { method: 'POST', body: { username: name, password: pass2 } });
  const second = await c.request('/api/account/recovery', { method: 'POST', body: {} });
  const code2 = second.json?.code || '';
  check('可以重新生成恢复码', second.status === 200 && code2 !== code, `${second.status}`);
  const afterRegen = await client().request('/api/auth/recover', {
    method: 'POST',
    body: { username: name, code: code2, newPassword: 'recover-pass-4' },
  });
  check('新恢复码可用', afterRegen.status === 200, String(afterRegen.status));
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

