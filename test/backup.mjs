/**
 * backup.mjs（测试）—— 数据备份工具。
 *
 * 验证的是"这份备份真能用来恢复"这件事：
 *   1. 快照能打开、integrity_check=ok
 *   2. 快照里的行数与源库一致（不是空壳）
 *   3. VACUUM INTO 会把 WAL 里的数据也算进去（直接 cp 主文件会丢）
 *   4. 保留策略只留指定份数
 *   5. --quick 不打包配图
 *   6. 快照可以被当成数据库正常使用（拿它查得到数据）
 *
 * 跑法：node test/backup.mjs
 */

import { DatabaseSync } from 'node:sqlite';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ROOT = mkdtempSync(join(tmpdir(), 'dread-backup-'));
const DATA_DIR = join(ROOT, 'data');
const IMAGE_DIR = join(DATA_DIR, 'images');
const DB_FILE = join(DATA_DIR, 'dread.db');
const BACKUP_DIR = join(ROOT, 'backups');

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

function runBackup(extraArgs = []) {
  const out = execFileSync(process.execPath, [join('tools', 'backup.mjs'), '--dir', BACKUP_DIR, ...extraArgs], {
    encoding: 'utf8',
    env: { ...process.env, DATA_DIR, DB_FILE, IMAGE_DIR, BACKUP_DIR, NODE_NO_WARNINGS: '1' },
  });
  return out;
}

mkdirSync(IMAGE_DIR, { recursive: true });
mkdirSync(join(IMAGE_DIR, 'case-a'), { recursive: true });
writeFileSync(join(IMAGE_DIR, 'case-a', 'scene.webp'), Buffer.from('fake-image-bytes'));

console.log('== 造一份带 WAL 数据的库 ==');
{
  const db = new DatabaseSync(DB_FILE);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE users (id TEXT PRIMARY KEY, username TEXT);
    CREATE TABLE cases (case_key TEXT PRIMARY KEY, user_id TEXT, record TEXT, created_at TEXT);
    CREATE TABLE images (case_key TEXT, target TEXT, status TEXT, PRIMARY KEY (case_key, target));
    CREATE TABLE usage_daily (day TEXT, scope TEXT, actor TEXT, used INTEGER, updated_at TEXT, PRIMARY KEY (day, scope, actor));
  `);
  for (let i = 0; i < 12; i += 1) db.prepare('INSERT INTO users VALUES (?, ?)').run(`u${i}`, `user${i}`);
  db.prepare('INSERT INTO cases VALUES (?, ?, ?, ?)').run('c1', 'u0', '{"title":"备份测试"}', '2026-01-01T00:00:00Z');
  db.prepare('INSERT INTO images VALUES (?, ?, ?)').run('c1', 'scene', 'ready');
  db.prepare('INSERT INTO usage_daily VALUES (?, ?, ?, ?, ?)').run('2026-12-05', 'generate', 'site', 7, '2026-12-05T00:00:00Z');
  // 关键：不 close，数据还压在 WAL 里 —— 这正是"直接 cp 主文件会丢"的场景
}

const probe = new DatabaseSync(DB_FILE);
const walRows = probe.prepare('SELECT COUNT(*) AS c FROM users').get().c;
check('源库能读到 12 个用户', walRows === 12, String(walRows));
// 必须关掉：Windows 上句柄没释放会导致后面删临时目录 EPERM
probe.close();

console.log('== 生成快照 ==');
let snapshotName = '';
{
  const out = runBackup();
  check('工具执行成功', out.includes('完成'), out.slice(-120));

  const files = readdirSync(BACKUP_DIR);
  snapshotName = files.find((f) => f.startsWith('dread-') && f.endsWith('.db')) || '';
  check('生成了数据库快照', Boolean(snapshotName), files.join(', '));
  check('生成了配图包', files.some((f) => f.startsWith('images-') && f.endsWith('.tar.gz')), files.join(', '));
  check('生成了清单文件', files.includes('latest.json'), files.join(', '));

  const manifest = JSON.parse(readFileSync(join(BACKUP_DIR, 'latest.json'), 'utf8'));
  check('清单记录了行数', manifest.database?.rows?.users === 12, JSON.stringify(manifest.database?.rows));
}

console.log('== 快照是完整可用的（含 WAL 数据）==');
{
  const snap = new DatabaseSync(join(BACKUP_DIR, snapshotName), { readOnly: true });
  const integrity = snap.prepare('PRAGMA integrity_check').get();
  check('integrity_check = ok', Object.values(integrity)[0] === 'ok', JSON.stringify(integrity));

  const users = snap.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  check('快照里有全部 12 个用户（WAL 内容没丢）', users === 12, String(users));

  const title = JSON.parse(snap.prepare('SELECT record FROM cases WHERE case_key = ?').get('c1').record).title;
  check('快照里能查到副本内容', title === '备份测试', title);

  const usage = snap.prepare('SELECT used FROM usage_daily WHERE actor = ?').get('site')?.used;
  check('快照里有用量数据', usage === 7, String(usage));
  snap.close();
}

console.log('== --quick 只备份数据库 ==');
{
  const before = readdirSync(BACKUP_DIR).filter((f) => f.startsWith('images-')).length;
  runBackup(['--quick']);
  const after = readdirSync(BACKUP_DIR).filter((f) => f.startsWith('images-')).length;
  check('--quick 不新增配图包', after === before, `${before} -> ${after}`);
}

console.log('== 保留策略 ==');
{
  // 连跑几次，超过 keep-db 的旧快照应被删掉
  for (let i = 0; i < 4; i += 1) {
    runBackup(['--quick', '--keep-db', '2']);
    // 文件名按秒级时间戳，连续跑可能撞名，sleep 保证唯一
    execFileSync(process.execPath, ['-e', 'setTimeout(()=>{}, 1100)']);
  }
  const dbFiles = readdirSync(BACKUP_DIR).filter((f) => f.startsWith('dread-') && f.endsWith('.db'));
  check('数据库快照只保留 2 份', dbFiles.length <= 2, dbFiles.join(', '));
}

console.log('== 坏输入要失败，而不是产出坏备份 ==');
{
  let failed = false;
  try {
    execFileSync(process.execPath, [join('tools', 'backup.mjs'), '--dir', BACKUP_DIR], {
      encoding: 'utf8',
      env: { ...process.env, DATA_DIR: join(ROOT, 'nope'), DB_FILE: join(ROOT, 'nope', 'x.db'), BACKUP_DIR, NODE_NO_WARNINGS: '1' },
    });
  } catch {
    failed = true;
  }
  check('数据库不存在时以非 0 退出', failed === true);
}

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);

try {
  rmSync(ROOT, { recursive: true, force: true, maxRetries: 3 });
} catch {
  // Windows 上偶发句柄未释放，清不掉不影响测试结论
}
process.exitCode = fail === 0 ? 0 : 1;
