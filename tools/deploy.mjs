/**
 * deploy.mjs —— 一键部署到 horror.yuncai.site。
 *
 * 流程：构建 → 打包 → 上传 → 远端安装（代码 + systemd + nginx 上游）→ 公网实测
 *
 * 用法：
 *   node tools/deploy.mjs --dry-run   只看会做什么
 *   node tools/deploy.mjs             真部署
 *
 * 前置：ssh <DEPLOY_HOST> 免密、服务器 sudo -n 免密、nginx 已有 horror.yuncai.site 配置。
 *
 * 部署目标不写死在代码里（这个仓库是公开的）：
 *   优先读环境变量 DEPLOY_HOST，其次读本目录下的 .deploy-host（已 gitignore）。
 *   两个都没有就报错退出，避免误连到别人的机器。
 *
 * 设计取舍：
 *   - 不碰 nginx 的证书段，只改 proxy_pass 的上游端口，避免破坏已签好的证书配置
 *   - 旧的 /srv/dread-archive 会先备份再替换，回滚就是 mv 回来
 *   - 公网实测走真实 HTTPS，失败就抛错，不假装成功
 */

import { execFileSync, spawnSync } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const APP = resolve(HERE, '..');
const DRY_RUN = process.argv.includes('--dry-run');
const FORCE_RESTART = process.argv.includes('--force');

/**
 * 部署目标：不把主机名写进公开仓库。
 * 环境变量优先，其次读本地 .deploy-host（已 gitignore）。
 */
function resolveDeployHost() {
  const fromEnv = String(process.env.DEPLOY_HOST || '').trim();
  if (fromEnv) return fromEnv;
  const localFile = join(APP, '.deploy-host');
  if (existsSync(localFile)) {
    const fromFile = readFileSync(localFile, 'utf8').trim();
    if (fromFile) return fromFile;
  }
  return '';
}

const HOST = resolveDeployHost();
if (!HOST) {
  console.error('未配置部署目标。二选一：');
  console.error('  DEPLOY_HOST=your-server node tools/deploy.mjs');
  console.error(`  echo your-server > ${join(APP, '.deploy-host')}`);
  process.exit(1);
}
const DOMAIN = 'horror.yuncai.site';
const SSH = ['-o', 'BatchMode=yes'];
const REMOTE_DIR = '/srv/dread-archive';
const ENV_FILE = '/etc/dread-archive/dread.env';
const SERVICE = 'dread-archive.service';
/** 备份放在数据目录旁边：同一个盘，防误删与逻辑损坏（不防磁盘故障） */
const BACKUP_DIR = '/srv/dread-archive-backups';
const PORT = 18730;

function sh(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { stdio: 'inherit', shell: false, ...opts });
  if (r.error) throw new Error(`${cmd} 无法启动：${r.error.message}`);
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} 失败（exit ${r.status}）`);
  return r;
}

/**
 * 跑远端命令并取回输出。
 * 沙箱有时不允许用管道捕获子进程输出，所以把 fd 指向临时文件再读。
 */
let seq = 0;
function ssh(cmd) {
  const outFile = join(tmpdir(), `dread-ssh-${process.pid}-${seq++}.out`);
  const fd = openSync(outFile, 'w');
  let r;
  try {
    r = spawnSync('ssh', [...SSH, HOST, cmd], { stdio: ['ignore', fd, fd] });
  } finally {
    closeSync(fd);
  }
  let text = '';
  try {
    text = readFileSync(outFile, 'utf8');
  } catch {
    /* ignore */
  }
  rmSync(outFile, { force: true });
  if (r.error) throw new Error(`ssh 无法启动：${r.error.message}`);
  if (r.status !== 0) {
    throw new Error(`ssh 失败（exit ${r.status}）：${cmd.slice(0, 100)}\n${text.slice(-1200)}`);
  }
  return text;
}

/* ─────────────────────────────────────── 1. 本地闸门 ───────────────── */

console.log('== [1/5] 本地构建与自检 ==');
sh(process.execPath, [join(APP, 'test', 'selftest.mjs')]);
sh(process.execPath, [join(APP, 'scripts', 'build.mjs')]);
console.log('   ✓ 自检通过，dist/ 已重建');

if (DRY_RUN) {
  console.log('\ndry-run：会做以下事情');
  console.log(`   上传 dist/ + server/ + package.json → ${REMOTE_DIR}`);
  console.log(`   systemd ${SERVICE}（127.0.0.1:${PORT}，配置 ${ENV_FILE}）`);
  console.log(`   nginx ${DOMAIN} 的上游改成 127.0.0.1:${PORT}`);
  console.log(`   公网实测 https://${DOMAIN}/`);
  process.exit(0);
}

/* ─────────────────────────────────────── 2. 打包上传 ───────────────── */

console.log('== [2/5] 打包上传 ==');
const tgz = join(tmpdir(), `dread-archive-${Date.now()}.tgz`);
// 连 test/ 及共享纯函数模块一起上传：Linux 上 server 与 test/graceful.mjs 都可直接引用
sh('tar', ['-czf', tgz, '-C', APP, 'dist', 'server', 'src/case-auditor.mjs', 'src/play-engine.mjs', 'package.json', 'deploy', 'test', 'tools']);
sh('scp', [...SSH, '-q', tgz, `${HOST}:/tmp/dread-archive.tgz`]);
const sizeMb = (readFileSync(tgz).length / 1024 / 1024).toFixed(2);
console.log(`   ✓ 已上传（${sizeMb} MB）`);

/* ─────────────────────────────────────── 3. 远端安装 ───────────────── */

console.log('== [3/5] 远端安装 ==');
const install = ssh(`
set -eu
STAMP=$(date +%Y%m%d-%H%M%S)

# 备份旧代码，回滚就是 mv 回来
#
# 两个必须的点：
#   1. 不备份 data/ —— 那是运行中的数据库和配图（用户资产），
#      跟着代码一起回滚反而是灾难；而且它会让每份备份涨到 10MB+。
#   2. 只留最近 3 份 —— 每次部署都堆一份，磁盘会被慢慢吃光
#      （实测堆到 123MB，磁盘 88%）。
if sudo test -d ${REMOTE_DIR}; then
  sudo rm -rf ${REMOTE_DIR}.bak-${'$'}STAMP
  sudo cp -r ${REMOTE_DIR} ${REMOTE_DIR}.bak-${'$'}STAMP
  sudo rm -rf ${REMOTE_DIR}.bak-${'$'}STAMP/data
  echo "  已备份旧版本: ${REMOTE_DIR}.bak-${'$'}STAMP（不含 data/）"

  KEEP=3
  OLD=$(sudo ls -1dt ${REMOTE_DIR}.bak-* 2>/dev/null | tail -n +$((KEEP + 1)) || true)
  if [ -n "$OLD" ]; then
    echo "$OLD" | while read -r d; do
      [ -n "$d" ] && sudo rm -rf "$d"
    done
    echo "  已清理旧备份，保留最近 $KEEP 份"
  fi
fi

sudo rm -rf /tmp/dread-stage && sudo mkdir -p /tmp/dread-stage
sudo tar -xzf /tmp/dread-archive.tgz -C /tmp/dread-stage
# 数据目录（SQLite + 配图）在替换代码时不能动，所以单独建、单独授权
sudo install -d -o www-data -g www-data -m 0750 ${REMOTE_DIR}/data
# 备份目录：www-data 要能写（定时备份单元以 www-data 运行）
sudo install -d -o root -g www-data -m 0770 ${BACKUP_DIR}
sudo rm -rf ${REMOTE_DIR}/dist ${REMOTE_DIR}/server ${REMOTE_DIR}/deploy ${REMOTE_DIR}/test ${REMOTE_DIR}/tools ${REMOTE_DIR}/package.json
sudo cp -r /tmp/dread-stage/. ${REMOTE_DIR}/
sudo chown -R www-data:www-data ${REMOTE_DIR}
sudo chmod 0750 ${REMOTE_DIR}/data

# 部署前先给数据库拍一张快照。
# 代码回滚有 .bak，数据回滚原来什么都没有 —— 迁移写坏了就真丢。
if sudo test -f ${REMOTE_DIR}/data/dread.db; then
  sudo DATA_DIR=${REMOTE_DIR}/data BACKUP_DIR=${BACKUP_DIR} \\
    /usr/local/bin/node22 ${REMOTE_DIR}/tools/backup.mjs --quick --prefix predeploy- --keep-db 3 || \\
    echo "  ! 部署前数据快照失败（不阻断部署）"
fi

# 环境文件只在缺失时创建，之后不会覆盖服务器上手工填的密钥
sudo install -d -m 0750 -o root -g www-data $(dirname ${ENV_FILE})
if sudo test -f ${ENV_FILE}; then
  echo "  环境文件已存在，保留原值"
else
  cat <<'ENVEOF' | sudo tee ${ENV_FILE} >/dev/null
LLM_BASE_URL=
LLM_KEY=
LLM_MODEL=
TEMPERATURE=0.85
DAILY_CAP=200
RATE_PER_IP=20
RETRIES=1
UPSTREAM_TIMEOUT_MS=300000
PORT=${PORT}
HOST=127.0.0.1
ENVEOF
  sudo chown root:www-data ${ENV_FILE}
  sudo chmod 0640 ${ENV_FILE}
  echo "  ! 已创建 ${ENV_FILE}，但密钥为空 —— 填好再重启，否则站点是演示模式"
fi

sudo systemctl daemon-reload
sudo systemctl enable ${SERVICE} >/dev/null 2>&1 || true

# 先装 unit（含 TimeoutStopSec），再重启。
# 服务端收到 SIGTERM 会停止接新请求并等手上的生成做完，
# 配合 systemd 的 TimeoutStopSec，重启不会掐断正在等待的用户。
sudo cp ${REMOTE_DIR}/deploy/dread-archive.service /etc/systemd/system/${SERVICE}

# 每日备份单元
sudo cp ${REMOTE_DIR}/deploy/dread-backup.service /etc/systemd/system/dread-backup.service
sudo cp ${REMOTE_DIR}/deploy/dread-backup.timer /etc/systemd/system/dread-backup.timer
sudo systemctl daemon-reload
sudo systemctl enable dread-backup.timer >/dev/null 2>&1 || true
sudo systemctl restart dread-backup.timer
echo "  ✓ 每日备份定时器已启用（下次：$(systemctl list-timers dread-backup.timer --no-pager 2>/dev/null | sed -n 2p | awk '{print $1, $2, $3}')）"

# 重启前先看是否还有在途后台配图，尽量等它画完再切进程（--force 可跳过等待）
if [ "${FORCE_RESTART ? '1' : '0'}" != "1" ]; then
  for i in $(seq 1 18); do
    qlen=$(curl -sS --max-time 2 http://127.0.0.1:${PORT}/api/health 2>/dev/null | sed -n 's/.*"imageQueueLength":\\([0-9][0-9]*\\).*/\\1/p')
    if [ -z "$qlen" ] || [ "$qlen" = "0" ]; then
      break
    fi
    echo "  等待在途配图完成（剩余 $qlen 项，第 $i/18 次检查）…"
    sleep 5
  done
fi

sudo systemctl restart ${SERVICE}
sleep 3
if ! sudo systemctl is-active --quiet ${SERVICE}; then
  echo "  ✗ 服务未启动，日志："
  sudo journalctl -u ${SERVICE} -n 25 --no-pager || true
  exit 1
fi
echo "  ✓ ${SERVICE} active"

# nginx 只改上游端口，不碰证书段
NGX=/etc/nginx/sites-available/${DOMAIN}
if sudo test -f "$NGX"; then
  if ! sudo grep -q "proxy_pass http://127.0.0.1:${PORT};" "$NGX"; then
    sudo cp "$NGX" "$NGX.bak-${'$'}STAMP"
    sudo sed -i -E "s|proxy_pass http://127\\.0\\.0\\.1:[0-9]+;|proxy_pass http://127.0.0.1:${PORT};|" "$NGX"
    echo "  已切换 nginx 上游到 :${PORT}"
  fi
  sudo nginx -t && sudo systemctl reload nginx
else
  echo "  ! 没有 $NGX，跳过 nginx（首次部署需先建站点配置）"
fi

echo "  --- 回环自测 ---"
curl -s -m 10 http://127.0.0.1:${PORT}/api/health
`);
console.log(install.trimEnd());

/* ─────────────────────────────────────── 4. 公网实测 ───────────────── */

console.log('== [4/5] 公网实测 ==');
const probe = ssh(`
set +e
echo "--- 首页 ---"
curl -s -o /dev/null -w '%{http_code}\\n' -m 15 https://${DOMAIN}/
echo "--- 标题 ---"
curl -s -m 15 https://${DOMAIN}/ | grep -o '<title>[^<]*</title>'
echo "--- health ---"
curl -s -m 15 https://${DOMAIN}/api/health
echo
echo "--- 关键静态资源 ---"
for p in /app.js /styles.css /favicon.svg /assets/covers/clocktower.webp; do
  printf '%s ' "$p"
  curl -s -o /dev/null -w '%{http_code}\\n' -m 15 "https://${DOMAIN}$p"
done
`);
console.log(probe.trimEnd());

if (!/"ok":true/.test(probe)) throw new Error('公网 /api/health 不 ok');
if (!/200/.test(probe)) throw new Error('公网首页没有返回 200');
if (!probe.includes('歧路档案')) throw new Error('公网标题不是歧路档案（可能还指向旧服务）');

/* ─────────────────────────────────────── 5. 收尾 ───────────────────── */

console.log('== [5/5] 收尾 ==');
rmSync(tgz, { force: true });
ssh('rm -f /tmp/dread-archive.tgz');
console.log('\n部署完成：公网实测通过。');


