/**
 * restore-backup.mjs —— 从快照恢复数据库。
 *
 * 这是危险操作，所以默认只打印将要执行的命令；必须显式加 --yes 才动手。
 *
 * 用法（在服务器上，用 sudo）：
 *   sudo node22 tools/restore-backup.mjs /srv/dread-archive-backups/dread-20261205-033000.db
 *   sudo node22 tools/restore-backup.mjs /srv/dread-archive-backups/dread-20261205-033000.db --yes
 *
 * 流程：校验快照 → 给当前库拍一张 pre-restore 快照（后悔药）→ 停服务
 *       → 覆盖 dread.db 并删掉 -wal/-shm（旧 WAL 套新库会直接损坏）
 *       → 起服务 → 请求 /api/health 确认
 */

import { DatabaseSync } from 'node:sqlite';
import { execFileSync } from 'node:child_process';
import { existsSync, copyFileSync, rmSync, statSync } from 'node:fs';
import { basename, join, normalize } from 'node:path';

const args = process.argv.slice(2);
const snapshot = args.find((a) => !a.startsWith('--'));
const CONFIRM = args.includes('--yes');

const DATA_DIR = normalize(process.env.DATA_DIR || '/srv/dread-archive/data');
const DB_FILE = normalize(process.env.DB_FILE || join(DATA_DIR, 'dread.db'));
const SERVICE = process.env.SERVICE || 'dread-archive.service';
const PORT = process.env.PORT || '18730';

if (!snapshot) {
  console.error('用法：restore-backup.mjs <快照.db> [--yes]');
  process.exit(1);
}
if (!existsSync(snapshot)) {
  console.error(`快照不存在：${snapshot}`);
  process.exit(1);
}

/* 1. 先确认这份快照本身是好的，别拿坏文件覆盖好库 */
try {
  const db = new DatabaseSync(snapshot);
  const check = db.prepare('PRAGMA integrity_check').get();
  const flag = check ? Object.values(check)[0] : null;
  const users = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  const cases = db.prepare('SELECT COUNT(*) AS c FROM cases').get().c;
  db.close();
  if (flag !== 'ok') throw new Error(`integrity_check=${flag}`);
  console.log(`快照校验通过：${basename(snapshot)} · ${(statSync(snapshot).size / 1024).toFixed(1)} KB · users=${users} cases=${cases}`);
} catch (err) {
  console.error(`快照不可用：${String(err?.message || err)}`);
  process.exit(1);
}

const steps = [
  `# 给当前库拍一张后悔药快照`,
  `sudo DATA_DIR=${DATA_DIR} /usr/local/bin/node22 /srv/dread-archive/tools/backup.mjs --quick --prefix pre-restore- --keep-db 3`,
  `# 停服务`,
  `sudo systemctl stop ${SERVICE}`,
  `# 覆盖数据库并清掉旧的 -wal/-shm`,
  `sudo cp ${snapshot} ${DB_FILE}`,
  `sudo rm -f ${DB_FILE}-wal ${DB_FILE}-shm`,
  `# 起服务`,
  `sudo systemctl start ${SERVICE}`,
  `curl -s http://127.0.0.1:${PORT}/api/health`,
];

if (!CONFIRM) {
  console.log('\n这是恢复操作，会覆盖当前数据库。将要执行：\n');
  for (const line of steps) console.log(`  ${line}`);
  console.log('\n确认无误后加上 --yes 重跑。');
  process.exit(0);
}

console.log('\n== 开始恢复 ==');

// 2. 后悔药
try {
  execFileSync('/usr/local/bin/node22', ['/srv/dread-archive/tools/backup.mjs', '--quick', '--prefix', 'pre-restore-', '--keep-db', '3'], {
    env: { ...process.env, DATA_DIR },
    stdio: 'inherit',
  });
} catch (err) {
  console.error(`后悔药快照失败，中止恢复：${String(err?.message || err)}`);
  process.exit(1);
}

// 3. 停服务 → 覆盖 → 起服务
const run = (cmd, cmdArgs) => {
  console.log(`  $ ${cmd} ${cmdArgs.join(' ')}`);
  execFileSync(cmd, cmdArgs, { stdio: 'inherit' });
};

run('systemctl', ['stop', SERVICE]);
copyFileSync(snapshot, DB_FILE);
for (const suffix of ['-wal', '-shm']) {
  const sidecar = `${DB_FILE}${suffix}`;
  if (existsSync(sidecar)) rmSync(sidecar, { force: true });
}
run('systemctl', ['start', SERVICE]);

// 4. 确认
await new Promise((r) => setTimeout(r, 2500));
try {
  const res = await fetch(`http://127.0.0.1:${PORT}/api/health`, { signal: AbortSignal.timeout(5000) });
  const body = await res.json();
  console.log(`\n服务已恢复：${JSON.stringify(body)}`);
  console.log(body.ok ? '\n✅ 恢复完成' : '\n❌ 服务起来了但健康检查异常，请查 journalctl');
  process.exitCode = body.ok ? 0 : 1;
} catch (err) {
  console.error(`\n❌ 服务未响应，请查：journalctl -u ${SERVICE} -n 50`);
  process.exitCode = 1;
}
