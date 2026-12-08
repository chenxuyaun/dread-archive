// @ts-check
/**
 * config.mjs —— 服务端唯一的环境变量入口。
 *
 * 所有 process.env 的读取集中在这里，在模块加载时解析一次：
 *   - 其它模块只拿解析后的值，不再各自 Number(process.env.X) / 兜默认值；
 *   - 默认值、上下限一处可查，与 .env.example 对照。
 *
 * 注意：集成测试先设好 env 再 import server.mjs，所以"加载时解析"是安全的。
 */

import { dirname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadOauthConfig } from './oauth.mjs';
import { loadImageConfig } from './imagery.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
export const PROJECT_ROOT = normalize(join(HERE, '..'));

/**
 * 把环境变量解析成有界整数；不是数字时用默认值。
 * @param {unknown} value
 * @param {number} dflt
 * @param {number} min
 * @param {number} max
 */
export function toInt(value, dflt, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return dflt;
  return Math.min(max, Math.max(min, Math.trunc(n)));
}

/**
 * 模型通道（OpenAI 兼容）配置。
 * @param {NodeJS.ProcessEnv} [env]
 */
export function loadLlmConfig(env = process.env) {
  const rawBase = String(env.LLM_BASE_URL ?? '').trim();
  const baseURL = rawBase.replace(/\/+$/, '');
  if (baseURL) {
    try {
      // eslint-disable-next-line no-new
      new URL(baseURL);
    } catch {
      console.error(`[dread] FATAL: LLM_BASE_URL 不是合法 URL: ${JSON.stringify(rawBase)}`);
      process.exit(1);
    }
  }
  const key = String(env.LLM_KEY ?? '').trim();
  const endpoint = baseURL ? `${baseURL}/chat/completions` : '';
  return {
    key,
    baseURL,
    baseOk: true,
    endpoint,
    /** 有 key 且有端点才算接入了模型，否则前端进入演示模式 */
    configured: Boolean(key && endpoint),
    model: String(env.LLM_MODEL ?? 'deepseek-chat').trim() || 'deepseek-chat',
    port: toInt(env.PORT, 18730, 1, 65535),
    host: String(env.HOST || '127.0.0.1'),
    dailyCap: toInt(env.DAILY_CAP, 200, 0, 1_000_000),
    ratePerIp: toInt(env.RATE_PER_IP, 20, 0, 100_000),
    /** 0 = 不向上游发 max_tokens，交给上游默认值（推理模型必须这样） */
    maxTokens: toInt(env.MAX_TOKENS, 0, 0, 200_000),
    temperature: Math.min(1.2, Math.max(0, Number(env.TEMPERATURE ?? 0.85) || 0.85)),
    /** 上游单次生成超时。推理模型很慢，默认给足 5 分钟 */
    upstreamTimeoutMs: toInt(env.UPSTREAM_TIMEOUT_MS, 300_000, 5_000, 900_000),
    /** 结构化校验不过时自动重试的次数（不含首次） */
    retries: toInt(env.RETRIES, 1, 0, 3),
  };
}

export const CFG = loadLlmConfig();

/* ─────────────────────────────────────────── 路径 ───────────────────── */

/** 数据库与图片都放在 DATA_DIR 下：备份就是拷一个目录 */
export const DATA_DIR = normalize(process.env.DATA_DIR || join(PROJECT_ROOT, 'data'));
export const DB_FILE = normalize(process.env.DB_FILE || join(DATA_DIR, 'dread.db'));
export const IMAGE_DIR = normalize(process.env.IMAGE_DIR || join(DATA_DIR, 'images'));
export const PUBLIC_DIR = normalize(process.env.PUBLIC_DIR || join(PROJECT_ROOT, 'dist'));

/** 对外地址：og:image 必须是绝对 URL，爬虫不会自己补全 */
export const PUBLIC_ORIGIN = String(
  process.env.PUBLIC_ORIGIN || `https://${process.env.PUBLIC_HOST || 'horror.yuncai.site'}`
).replace(/\/$/, '');

/* ─────────────────────────────────────────── 请求与额度 ─────────────── */

/** 普通 JSON 请求体上限 */
export const MAX_BODY_BYTES = 16 * 1024;

/** 配图闸门的两个数：每人每天、每 IP 每小时 */
export const IMAGE_LIMITS = {
  dailyCap: toInt(process.env.IMAGE_DAILY_CAP, 12, 0, 10_000),
  ratePerIp: toInt(process.env.IMAGE_RATE_PER_IP, 8, 0, 10_000),
};

/** 运维统计接口的口令（空 = 只允许本机直连访问） */
export const STATS_TOKEN = String(process.env.STATS_TOKEN || '').trim();

/* ─────────────────────────────────────────── 第三方通道 ─────────────── */

export const OAUTH = loadOauthConfig();
export const IMAGE = loadImageConfig();
