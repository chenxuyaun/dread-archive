/**
 * backup.mjs —— 数据备份（零依赖）。
 *
 * 为什么不能直接 cp：
 *   数据库是 WAL 模式，`dread.db` 本身可能只有几 KB，真正的数据还在
 *   `dread.db-wal` 里。直接拷主文件会拿到一个"看起来正常、实际丢数据"的库。
 *   所以用 `VACUUM INTO` 生成一致性快照 —— 它会读出完整内容写成一个新库。
 *
 * 用法：
 *   node tools/backup.mjs                  # 数据库 + 配图
 *   node tools/backup.mjs --quick          # 只备份数据库（部署前用）
 *   node tools/backup.mjs --prefix predeploy-
 *   node tools/backup.mjs --dir /path/to/backups --keep-db 7 --keep-images 3
 *
 * 环境变量：DB_FILE / DATA_DIR / BACKUP_DIR
 *
 * 退出码：0 成功；1 失败（快照损坏、行数对不上、磁盘写不进）
 */

import { DatabaseSync } from 'node:sqlite';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, basename, join, normalize } from 'node:path';

/* ─────────────────────────────────────────── 参数 ───────────────────── */

const argv = process.argv.slice(2);
const has = (flag) => argv.includes(flag);
const valueOf = (flag, dflt) => {
  const i = argv.indexOf(flag);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : dflt;
};

const DATA_DIR = normalize(process.env.DATA_DIR || join(process.cwd(), 'data'));
const DB_FILE = normalize(process.env.DB_FILE || join(DATA_DIR, 'dread.db'));
const IMAGE_DIR = normalize(process.env.IMAGE_DIR || join(DATA_DIR, 'images'));
// 默认放在数据目录旁边：同一个盘，防误删与逻辑损坏；不防磁盘故障（README 里写清）
const BACKUP_DIR = normalize(valueOf('--dir', process.env.BACKUP_DIR || `${DATA_DIR}-backups`));
const PREFIX = valueOf('--prefix', '');
const QUICK = has('--quick');
const KEEP_DB = Math.max(1, Number(valueOf('--keep-db', process.env.BACKUP_KEEP_DB || 7)) || 7);
const KEEP_IMAGES = Math.max(1, Number(valueOf('--keep-images', process.env.BACKUP_KEEP_IMAGES || 3)) || 3);

const stamp = () => {
  const d = new Date();
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
};

function fail(message) {
  console.error(`[backup] 失败：${message}`);
  process.exit(1);
}

/* ─────────────────────────────────────────── 主流程 ─────────────────── */

if (!existsSync(DB_FILE)) fail(`数据库不存在：${DB_FILE}`);
mkdirSync(BACKUP_DIR, { recursive: true });

const STAMP = stamp();
const dbTarget = join(BACKUP_DIR, `${PREFIX}dread-${STAMP}.db`);

let sourceCounts = null;
let snapshotCounts = null;

console.log(`[backup] 源库 ${DB_FILE}`);
console.log(`[backup] 目标 ${BACKUP_DIR}`);

/**
 * 统计行数。表不存在时返回 null 而不是抛错。
 *
 * 为什么必须容错：部署前的快照跑在"旧库"上，而新版本可能刚加了表
 * （比如 usage_daily）。这时表还不存在，不是数据有问题，
 * 更不能因此判定快照失败（实测踩到过：部署前快照直接报错被跳过）。
 */
function safeCount(db, table) {
  try {
    return db.prepare(`SELECT COUNT(*) AS c FROM ${table}`).get().c;
  } catch {
    return null;
  }
}

/* 1. 一致性快照 */
try {
  if (existsSync(dbTarget)) rmSync(dbTarget, { force: true });
  const db = new DatabaseSync(DB_FILE);
  // VACUUM INTO 会读出完整数据（含 WAL）写成一个自洽的新库
  db.exec(`VACUUM INTO '${dbTarget.replace(/'/g, "''")}'`);
  sourceCounts = {
    users: safeCount(db, 'users'),
    cases: safeCount(db, 'cases'),
    images: safeCount(db, 'images'),
    usage: safeCount(db, 'usage_daily'),
  };
  db.close();
} catch (err) {
  fail(`快照生成失败：${String(err?.message || err)}`);
}

/* 2. 校验快照：完整性能开，行数对得上 */
try {
  const snap = new DatabaseSync(dbTarget);
  const integrity = snap.prepare('PRAGMA integrity_check').get();
  const flag = integrity ? Object.values(integrity)[0] : null;
  if (flag !== 'ok') throw new Error(`integrity_check=${flag}`);
  snapshotCounts = {
    users: safeCount(snap, 'users'),
    cases: safeCount(snap, 'cases'),
    images: safeCount(snap, 'images'),
    usage: safeCount(snap, 'usage_daily'),
  };
  snap.close();
} catch (err) {
  rmSync(dbTarget, { force: true });
  fail(`快照校验失败：${String(err?.message || err)}`);
}

const mismatch = Object.keys(sourceCounts).filter((k) => {
  // 快照期间可能有新写入，允许快照 >= 源（源侧读得早），但绝不能少
  return sourceCounts[k] != null && snapshotCounts[k] != null && snapshotCounts[k] < sourceCounts[k];
});
if (mismatch.length) {
  fail(`行数对不上（快照少于源库）：${mismatch.map((k) => `${k} ${snapshotCounts[k]}<${sourceCounts[k]}`).join(', ')}`);
}

const dbSize = statSync(dbTarget).size;
const dbSha = createHash('sha256').update(readFileSync(dbTarget)).digest('hex').slice(0, 16);
console.log(`[backup] 数据库快照 ${(dbSize / 1024).toFixed(1)} KB · sha256:${dbSha}`);
console.log(`[backup] 行数 ${JSON.stringify(snapshotCounts)}`);

/* 3. 配图打包（--quick 跳过） */
let imagesArchive = null;
let imagesSize = 0;
if (!QUICK) {
  const hasImages = existsSync(IMAGE_DIR) && readdirSync(IMAGE_DIR).length > 0;
  if (hasImages) {
    imagesArchive = join(BACKUP_DIR, `${PREFIX}images-${STAMP}.tar.gz`);
    try {
      // 用相对父目录的写法，避免 tar 里出现整条绝对路径
      execFileSync('tar', ['-czf', imagesArchive, '-C', dirname(IMAGE_DIR), basename(IMAGE_DIR)], {
        stdio: 'inherit',
      });
      imagesSize = statSync(imagesArchive).size;
      console.log(`[backup] 配图包 ${(imagesSize / 1024 / 1024).toFixed(1)} MB`);
    } catch (err) {
      imagesArchive = null;
      console.error(`[backup] 配图打包失败（不影响数据库快照）：${String(err?.message || err).slice(0, 160)}`);
    }
  } else {
    console.log('[backup] 没有配图，跳过打包');
  }
}

/* 4. 清单 */
const manifest = {
  at: new Date().toISOString(),
  prefix: PREFIX || null,
  database: { file: dbTarget.split(/[\\/]/).pop(), bytes: dbSize, sha256: dbSha, rows: snapshotCounts },
  images: imagesArchive ? { file: imagesArchive.split(/[\\/]/).pop(), bytes: imagesSize } : null,
  sourceCounts,
};
writeFileSync(join(BACKUP_DIR, `${PREFIX}latest.json`), JSON.stringify(manifest, null, 2));

/* 5. 保留策略 */
function prune(kind, keep) {
  const files = readdirSync(BACKUP_DIR)
    .filter((name) => name.startsWith(`${PREFIX}${kind}-`) && (name.endsWith('.db') || name.endsWith('.tar.gz')))
    .sort()
    .reverse();
  const drop = files.slice(keep);
  for (const name of drop) rmSync(join(BACKUP_DIR, name), { force: true });
  if (drop.length) console.log(`[backup] 清理 ${kind} 旧备份 ${drop.length} 份，保留 ${keep} 份`);
}
prune('dread', KEEP_DB);
if (!QUICK) prune('images', KEEP_IMAGES);

console.log(`[backup] 完成：${dbTarget}`);
process.exit(0);
