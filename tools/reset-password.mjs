/**
 * reset-password.mjs —— 在服务器上重置某个账号的密码。
 *
 * 为什么需要它：项目没有接邮件服务，「忘记密码发邮件」这条走不通。
 * 这里的替代方案是：管理员（有服务器权限的人）登录到机器上，跑这个脚本。
 *
 * 用法：
 *   sudo DATA_DIR=/srv/dread-archive/data /usr/local/bin/node22 tools/reset-password.mjs <用户名>
 *
 * 密码不会回显，也不会进命令行历史（交互读取，不是参数）。
 * 重置成功后会吊销该账号的全部会话，所有设备都需要重新登录。
 */

import { DatabaseSync } from 'node:sqlite';
import { existsSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, scryptSync } from 'node:crypto';

const HERE = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = normalize(process.env.DATA_DIR || join(HERE, '..', 'data'));
const DB_FILE = normalize(process.env.DB_FILE || join(DATA_DIR, 'dread.db'));

const username = process.argv.slice(2).find((a) => !a.startsWith('--'));

if (!username) {
  console.error('用法：reset-password.mjs <用户名>');
  process.exit(1);
}
if (!existsSync(DB_FILE)) {
  console.error(`数据库不存在：${DB_FILE}`);
  process.exit(1);
}

const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };

function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p }).toString('hex');
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt}$${hash}`;
}

/**
 * 不显示输入的提问。
 *
 * 刻意不用 readline：终端和管道（测试里会管道喂输入）两种情况下行为要一致。
 *
 * 关键点：管道输入可能一次把"密码\n密码\n"整段送来。
 * 第一次拿到换行就返回、把剩余字符丢掉的话，第二次会永远等不到输入
 * （实测会挂住并以 exit 13 结束）。所以剩余内容要留着给下一次用。
 */
let leftoverInput = '';

function askHidden(question) {
  return new Promise((resolve, reject) => {
    process.stdout.write(question);
    const stdin = process.stdin;
    const wasRaw = stdin.isTTY ? stdin.isRaw : false;
    if (stdin.isTTY) stdin.setRawMode(true);
    stdin.resume();

    const finish = (value, rest) => {
      stdin.removeListener('data', onData);
      stdin.removeListener('end', onEnd);
      if (stdin.isTTY) stdin.setRawMode(Boolean(wasRaw));
      leftoverInput = rest;
      process.stdout.write('\n');
      resolve(value);
    };
    const onEnd = () => {
      stdin.removeListener('data', onData);
      if (stdin.isTTY) stdin.setRawMode(Boolean(wasRaw));
      reject(new Error('没有收到输入'));
    };

    let value = '';
    const onData = (chunk) => {
      const text = chunk.toString('utf8');
      for (let i = 0; i < text.length; i += 1) {
        const ch = text[i];
        if (ch === '\n' || ch === '\r') {
          finish(value, text.slice(i + 1));
          return;
        }
        if (ch === '\u0003') {
          process.stdout.write('\n已取消\n');
          process.exit(1);
        }
        if (ch === '\u007f' || ch === '\b') {
          value = value.slice(0, -1);
          continue;
        }
        value += ch;
      }
    };

    // 上一轮剩下的输入先吃掉
    if (leftoverInput) {
      const buffered = leftoverInput;
      leftoverInput = '';
      onData(Buffer.from(buffered, 'utf8'));
      return;
    }
    stdin.on('data', onData);
    stdin.on('end', onEnd);
  });
}

const db = new DatabaseSync(DB_FILE);
const user = db.prepare('SELECT id, username, password_hash FROM users WHERE username = ? COLLATE NOCASE').get(username);

if (!user) {
  console.error(`找不到用户：${username}`);
  db.close();
  process.exit(1);
}

console.log(`账号：${user.username}${user.password_hash ? '' : '（当前无本地密码，可能是 linux.do 账号）'}`);

const first = await askHidden('新密码（至少 8 位，不回显）：');
if (first.length < 8) {
  console.error('密码至少 8 位，未做修改。');
  db.close();
  process.exit(1);
}
const second = await askHidden('再输一次：');
if (first !== second) {
  console.error('两次输入不一致，未做修改。');
  db.close();
  process.exit(1);
}

db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(first), user.id);
const revoked = db.prepare('DELETE FROM sessions WHERE user_id = ?').run(user.id).changes;
db.close();

console.log(`\n✅ 已重置 ${user.username} 的密码，并吊销 ${revoked} 个登录会话。`);
console.log('   现在可以用新密码登录了。');
