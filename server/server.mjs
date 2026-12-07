#!/usr/bin/env node
/**
 * server.mjs —— THE DREAD ARCHIVE（歧路档案）服务端
 *
 * 零第三方依赖，只用 Node 20+ 内置模块。
 *
 * 安全红线（改动前先读）：
 *   1. 模型 API Key 只从环境变量读。绝不写进前端、浏览器存储、日志、Git。
 *   2. 上游 baseURL / model / 采样参数一律取自环境变量，绝不从请求体读——
 *      否则这台机器就成了任何人都能 FREE 打的代理（SSRF + 无限刷额度）。
 *   3. 请求体只认白名单字段，长度全部截断。
 *   4. 不发任何 CORS 头：只给同源 nginx 反代用。
 *   5. 上游原始错误体不回给客户端，可能含账号信息。
 *
 * 环境变量见 .env.example。
 */

import http from 'node:http';
import httpModule from 'node:http';
import httpsModule from 'node:https';
import { createHash, randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { existsSync, readFileSync, unlinkSync } from 'node:fs';
import { dirname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  findDimension,
  findDifficulty,
  difficultyBrief,
  dimensionBrief,
  DEFAULT_DIFFICULTY,
  FEAR_SOURCES,
  STYLES,
  SIZES,
  TYPES,
  TASKS,
  PLACES,
  findGenre,
  genreBrief,
  difficultyForGenre,
} from './catalog.mjs';
import { systemPromptFor, buildUserPrompt, buildSectionRegeneratePrompt, buildAiReviewPrompt, buildNpcInteractPrompt, REGENERATE_SECTIONS } from './prompt.mjs';
import { beijingDayKey, beijingMinuteOfDay } from './daykey.mjs';
import { extractJson, validateRecord, describeFailure, salvageRecord, contentWarnings, normalizeLocations, normalizeTimeline, normalizeClues } from './validate.mjs';
import { auditCaseRecord } from '../src/case-auditor.mjs';
import * as playEngine from '../src/play-engine.mjs';
import { openDb, uuid, listCases, insertCase, findCaseForUser, updateCaseForUser, deleteCaseForUser, upsertImage, listImages, findImage, listPendingImages, findUserById, findUserByUsername, findUserByLinuxdoSub, createUser, touchLogin, bindLinuxdo, saveOauthState, takeOauthState, purgeGuestAccounts, adoptGuestData, takeDailyUsage, readDailyUsage, purgeUsageBefore, insertPlay, listPlays, playStats, casePopularity, unlockedEndings, listPlaysByDay, dailyStats, bestPlayForCase, bestPlayForDay, playSummary, dailySummary, findActiveShare, createShare, revokeShares, findSharePayload, incrementShareViews, seriesOf, seriesOverview, renameSeries, accountOverview, exportUserData, deleteUserAccount, importUserData, getWorldState, saveWorldState, resetWorldState } from './db.mjs';
import {
  register as registerUser,
  login as loginUser,
  currentUser,
  destroySession,
  issueSession,
  sessionCookie,
  clearCookie,
  clearGuestCookie,
  readGuestUser,
  isSecureRequest,
  resolveActor,
  changePassword,
  readCookie,
  SESSION_COOKIE,
  verifyPassword,
  issueRecoveryCode,
  recoverWithCode,
} from './auth.mjs';
import {
  loadOauthConfig,
  buildAuthorizeUrl,
  exchangeCode,
  fetchUserinfo,
  normalizeProfile,
  base64url,
} from './oauth.mjs';
import { loadImageConfig, buildImagePrompt, planImages, generateImage, saveImage } from './imagery.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = normalize(process.env.PUBLIC_DIR || join(HERE, '..', 'dist'));
/** 对外地址：og:image 必须是绝对 URL，爬虫不会自己补全 */
const PUBLIC_ORIGIN = String(process.env.PUBLIC_ORIGIN || `https://${process.env.PUBLIC_HOST || 'horror.yuncai.site'}`).replace(/\/$/, '');

const MAX_BODY_BYTES = 16 * 1024;

/* ─────────────────────────────────────────── 配置 ───────────────────── */

function toInt(value, dflt, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return dflt;
  return Math.min(max, Math.max(min, Math.trunc(n)));
}

function loadConfig() {
  const rawBase = String(process.env.LLM_BASE_URL ?? '').trim();
  const baseURL = rawBase.replace(/\/+$/, '');
  let baseOk = true;
  if (baseURL) {
    try {
      // eslint-disable-next-line no-new
      new URL(baseURL);
    } catch {
      baseOk = false;
      console.error(`[dread] FATAL: LLM_BASE_URL 不是合法 URL: ${JSON.stringify(rawBase)}`);
      process.exit(1);
    }
  }
  const key = String(process.env.LLM_KEY ?? '').trim();
  return {
    key,
    baseURL,
    baseOk,
    endpoint: baseURL ? `${baseURL}/chat/completions` : '',
    model: String(process.env.LLM_MODEL ?? 'deepseek-chat').trim() || 'deepseek-chat',
    port: toInt(process.env.PORT, 18730, 1, 65535),
    dailyCap: toInt(process.env.DAILY_CAP, 200, 0, 1_000_000),
    ratePerIp: toInt(process.env.RATE_PER_IP, 20, 0, 100_000),
    /** 0 = 不向上游发 max_tokens，交给上游默认值（推理模型必须这样） */
    maxTokens: toInt(process.env.MAX_TOKENS, 0, 0, 200_000),
    temperature: Math.min(1.2, Math.max(0, Number(process.env.TEMPERATURE ?? 0.85) || 0.85)),
    /** 上游单次生成超时。推理模型很慢，默认给足 5 分钟 */
    upstreamTimeoutMs: toInt(process.env.UPSTREAM_TIMEOUT_MS, 300_000, 5_000, 900_000),
    /** 结构化校验不过时自动重试的次数（不含首次） */
    retries: toInt(process.env.RETRIES, 1, 0, 3),
  };
}

const CFG = loadConfig();

/* ─────────────────────────────────────────── 账号 / 数据 / 配图 ─────── */

/** 数据库与图片都放在 DATA_DIR 下：备份就是拷一个目录 */
const DATA_DIR = normalize(process.env.DATA_DIR || join(HERE, '..', 'data'));
const DB_FILE = normalize(process.env.DB_FILE || join(DATA_DIR, 'dread.db'));
const IMAGE_DIR = normalize(process.env.IMAGE_DIR || join(DATA_DIR, 'images'));

openDb(DB_FILE);

const OAUTH = loadOauthConfig();
const IMAGE = loadImageConfig();

/** 配图闸门的两个数：每人每天、每 IP 每小时 */
const IMAGE_CFG = {
  dailyCap: toInt(process.env.IMAGE_DAILY_CAP, 12, 0, 10_000),
  ratePerIp: toInt(process.env.IMAGE_RATE_PER_IP, 8, 0, 10_000),
};

/* ─────────────────────────────────────────── 限流与额度 ─────────────── */

const rateMap = new Map();
const RATE_WINDOW_MS = 60 * 60 * 1000;

function rateAllow(ip, now = Date.now()) {
  if (CFG.ratePerIp <= 0) return true;
  if (rateMap.size > 5000) {
    for (const [k, hits] of rateMap) {
      if (!hits.length || now - hits[hits.length - 1] > RATE_WINDOW_MS) rateMap.delete(k);
    }
  }
  let hits = rateMap.get(ip);
  if (!hits) {
    hits = [];
    rateMap.set(ip, hits);
  }
  let drop = 0;
  while (drop < hits.length && now - hits[drop] >= RATE_WINDOW_MS) drop += 1;
  if (drop) hits.splice(0, drop);
  if (hits.length >= CFG.ratePerIp) return false;
  hits.push(now);
  return true;
}

/**
 * 站级每日生成额度。
 *
 * 计数落在 usage_daily 表里，不再存进程内存 —— 之前每次部署重启
 * 额度就归零，等于部署一次额度就重置（实测用户能无限刷）。
 */
const USAGE_ACTOR = 'site';
const USAGE_KEEP_DAYS = 30;

function dailyUsed() {
  return readDailyUsage({ day: beijingDayKey(), scope: 'generate', actor: USAGE_ACTOR });
}

function dailyTake() {
  return takeDailyUsage({
    day: beijingDayKey(),
    scope: 'generate',
    actor: USAGE_ACTOR,
    limit: CFG.dailyCap,
  }).ok;
}

/**
 * 配图额度。
 *
 * 生图比生成文字贵（每张 30-60 秒、真金白银），所以单独一套闸：
 *   - 每人每天 IMAGE_DAILY_CAP 张（游客也算一个人，就是它的隐藏账号）→ 落库，重启不丢
 *   - 每个 IP 每小时 IMAGE_RATE_PER_IP 张 → 留在内存，本来就是短窗口，重启清零无所谓
 */
const imageRate = new Map(); // ip -> [timestamps]

function imageQuotaTake(actorId, ip) {
  const hourlyCap = IMAGE_CFG.ratePerIp;
  const dailyCap = IMAGE_CFG.dailyCap;

  // 先查每小时（内存，便宜），再扣每天（数据库），顺序和语义都不能反：
  // 反了的话被小时限制挡回的请求会白白吃掉一个日额度
  if (hourlyCap > 0) {
    const now = Date.now();
    let hits = imageRate.get(ip) || [];
    hits = hits.filter((t) => now - t < 3600 * 1000);
    if (hits.length >= hourlyCap) {
      imageRate.set(ip, hits);
      return { ok: false, reason: 'hourly' };
    }
    hits.push(now);
    imageRate.set(ip, hits);
  }

  const result = takeDailyUsage({
    day: beijingDayKey(),
    scope: 'image',
    actor: actorId,
    limit: dailyCap,
  });
  if (!result.ok) return { ok: false, reason: 'daily' };
  return { ok: true, remaining: result.remaining };
}

/* ─────────────────────────────────────────── HTTP 小工具 ────────────── */

function sendJson(res, status, payload) {
  const buf = Buffer.from(JSON.stringify(payload), 'utf8');
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': buf.length,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(buf);
}

/** 带额外响应头（主要是 Set-Cookie）的 JSON 响应 */
function sendJsonWith(res, status, payload, extraHeaders = {}) {
  const buf = Buffer.from(JSON.stringify(payload), 'utf8');
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': buf.length,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  });
  res.end(buf);
}

function redirect(res, location, extraHeaders = {}) {
  res.writeHead(302, { Location: location, 'Cache-Control': 'no-store', ...extraHeaders });
  res.end();
}

/**
 * 同源校验。
 *
 * 会话 cookie 是 SameSite=Lax，跨站的表单提交带不上 cookie，
 * 但为防浏览器实现差异和遗漏，所有改状态的请求再核一次 Origin。
 * 没有 Origin（同源 GET、老浏览器）时放行——此时 SameSite 已足够。
 */
function sameOriginOk(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/**
 * 取当前操作者：登录用户优先，其次是该浏览器的游客身份。
 *
 * 为什么不再一律 401：把配图和保存卡在登录后面，等于让"完整副本"的核心体验
 * 先注册才能用。改成游客身份后，隔离仍然成立（每个浏览器一个隐藏账号），
 * 成本由单独的配图额度兜住。
 */
function requireActor(req, res) {
  const actor = resolveActor(req, res);
  if (!actor.user) {
    sendJson(res, 500, { ok: false, kind: 'server', message: '无法建立会话' });
    return null;
  }
  return actor;
}

function clientIp(req) {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    const first = xff.split(',')[0].trim();
    if (first) return first;
  }
  return req.socket?.remoteAddress || 'unknown';
}

/** 只允许本机访问的接口用：nginx 反代时看 X-Forwarded-For 也不行，必须直连 */
function isLoopback(req) {
  // 经过反代的请求一定带 X-Forwarded-For，此时 socket 地址是 nginx 的 127.0.0.1，
  // 只看 socket 会把公网流量误判成本机（曾经就是这样漏出去的）
  if (req.headers['x-forwarded-for']) return false;
  const addr = req.socket?.remoteAddress || '';
  return addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
}

function maskIp(ip) {
  if (typeof ip !== 'string') return 'unknown';
  if (ip.includes(':')) return ip.split(':').slice(0, 3).join(':') + '::';
  const parts = ip.split('.');
  return parts.length === 4 ? `${parts[0]}.${parts[1]}.${parts[2]}.0` : 'unknown';
}

function readBody(req, maxBytes = MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    let size = 0;
    let settled = false;
    const chunks = [];
    const fail = (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    };
    req.on('data', (chunk) => {
      if (settled) return;
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        req.destroy();
        fail(Object.assign(new Error('too large'), { tooLarge: true }));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks));
    });
    req.on('aborted', () => fail(new Error('aborted')));
    req.on('error', (err) => fail(err));
  });
}

/* ─────────────────────────────────────────── 参数白名单 ─────────────── */

const clip = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/**
 * 把请求体收敛成受控参数。未知值一律回落到默认，
 * 不让任意字符串（比如自定义地点）无限长地流进提示词。
 */
function pickInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;

  const genre = findGenre(body.genre);
  const requestedDimension = findDimension(body.dimension);
  const dimension = requestedDimension && genre.dimensionIds.includes(requestedDimension.id)
    ? requestedDimension
    : findDimension(genre.defaults.dimension);
  const difficulty = difficultyForGenre(
    findDifficulty(body.difficulty) || findDifficulty(DEFAULT_DIFFICULTY),
    genre
  );

  const placeName = clip(body.place, 24);
  const preset = genre.places.find((p) => p.name === placeName);

  const fear = genre.sources.includes(body.fear) ? body.fear : genre.defaults.source;
  const task =
    genre.tasks.includes(body.task) || (typeof body.task === 'string' && clip(body.task, 30))
      ? clip(body.task, 30) || TASKS[0]
      : genre.defaults.task;

  return {
    genre,
    dimension,
    difficulty,
    place: { name: placeName || genre.defaults.place, custom: !preset, image: preset?.image },
    fear,
    task,
    type: genre.types.includes(body.type) ? body.type : genre.defaults.type,
    size: SIZES.includes(body.size) ? body.size : SIZES[1],
    style: genre.styles.includes(body.style) ? body.style : genre.defaults.style,
    prompt: clip(body.prompt, 220),
    /**
     * 续作上下文：只带上一份副本的少量特征。
     *
     * 传整份记录过去既浪费 token 又会让模型照抄；只要「在哪、有什么东西、
     * 上次留下了什么悬念」，它就能把世界观接上，同时保持自己的写法。
     */
    series:
      body.series && typeof body.series === 'object'
        ? {
            title: clip(body.series.title, 40),
            place: clip(body.series.place, 30),
            entities: Array.isArray(body.series.entities)
              ? body.series.entities.map((n) => clip(n, 12)).filter(Boolean).slice(0, 4)
              : [],
            hook: clip(body.series.hook, 80),
          }
        : null,
    title: clip(body.title, 40),
    mechanism: clip(body.mechanism, 180),
    cost: clip(body.cost, 80),
  };
}

/* ─────────────────────────────────────────── 上游调用 ───────────────── */

async function callUpstream(system, user) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), CFG.upstreamTimeoutMs);

  const payload = {
    model: CFG.model,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    temperature: CFG.temperature,
    stream: false,
  };
  if (CFG.maxTokens > 0) payload.max_tokens = CFG.maxTokens;

  try {
    const res = await fetch(CFG.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${CFG.key}`,
      },
      body: JSON.stringify(payload),
      signal: ctrl.signal,
    });

    if (!res.ok) {
      try {
        await res.body?.cancel();
      } catch {
        /* ignore */
      }
      if (res.status === 401 || res.status === 403) return { kind: 'auth', status: res.status };
      if (res.status === 402 || res.status === 429) return { kind: 'quota', status: res.status };
      return { kind: 'upstream', status: res.status };
    }

    let json;
    try {
      json = await res.json();
    } catch {
      return { kind: 'empty', status: res.status };
    }

    const choice = json?.choices?.[0];
    const message = choice?.message ?? {};
    const content = typeof message.content === 'string' ? message.content : '';
    const reasoning = typeof message.reasoning_content === 'string' ? message.reasoning_content : '';
    // 推理模型（Agents-A1 / DeepSeek-R1 等）可能把内容写进 reasoning_content
    const text = content.trim() ? content : reasoning;

    if (!text.trim()) {
      return { kind: String(choice?.finish_reason ?? '') === 'length' ? 'truncated' : 'empty', status: res.status };
    }
    return { ok: true, text, finish: choice?.finish_reason ?? null };
  } catch (err) {
    const aborted = err?.name === 'AbortError';
    return { kind: aborted ? 'timeout' : 'network', status: aborted ? 'timeout' : 'fetch-failed' };
  } finally {
    clearTimeout(timer);
  }
}

/* ─────────────────────────────────────────── 上游流式调用 ───────────── */

/**
 * 向上游发起流式请求，边收边把思考/正文增量交给回调。
 *
 * 为什么单独写一份：现有的 callUpstream 用的是 fetch + 等完整响应，
 * 拿不到"正在想什么"。用户等 1-3 分钟只看到"正在生成"会以为是卡死，
 * 这里把 SSE 一段段解出来，前端就能实时滚动。
 *
 * 只连直连，不走代理：LLM 通道本来就在境外可直连，加代理反而多一跳。
 * 如果以后要代理，参照 oauth.mjs 的 tunnel 实现。
 */
function streamUpstream({ system, user, onDelta, onUsage }) {
  return new Promise((resolve, reject) => {
    const url = new URL(CFG.endpoint);
    const secure = url.protocol === 'https:';
    const transport = secure ? httpsModule : httpModule;

    const payload = JSON.stringify({
      model: CFG.model,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
      temperature: CFG.temperature,
      stream: true,
      ...(CFG.maxTokens > 0 ? { max_tokens: CFG.maxTokens } : {}),
    });

    const req = transport.request({
      method: 'POST',
      host: url.hostname,
      port: url.port || (secure ? 443 : 80),
      path: `${url.pathname}${url.search}`,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${CFG.key}`,
        Accept: 'text/event-stream',
        'Content-Length': Buffer.byteLength(payload),
      },
      timeout: CFG.upstreamTimeoutMs,
    });

    const state = { text: '', reasoning: '', finish: null, usage: null, startedAt: Date.now() };

    req.on('response', (res) => {
      if (res.statusCode !== 200) {
        res.resume();
        reject(Object.assign(new Error(`上游 HTTP ${res.statusCode}`), { status: res.statusCode }));
        return;
      }

      let buffer = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => {
        buffer += chunk;
        // SSE：事件之间用空行分隔；这里逐行消费，兼容 \r\n
        let index;
        while ((index = buffer.indexOf('\n')) >= 0) {
          const line = buffer.slice(0, index).replace(/\r$/, '');
          buffer = buffer.slice(index + 1);
          if (!line.startsWith('data:')) continue;
          const data = line.slice(5).trim();
          if (!data || data === '[DONE]') continue;
          let json;
          try {
            json = JSON.parse(data);
          } catch {
            continue;
          }
          const choice = json?.choices?.[0];
          if (json?.usage) {
            state.usage = json.usage;
            if (onUsage) onUsage(json.usage);
          }
          if (!choice) continue;
          if (choice.finish_reason) state.finish = choice.finish_reason;
          const delta = choice.delta || {};
          if (typeof delta.reasoning_content === 'string' && delta.reasoning_content) {
            state.reasoning += delta.reasoning_content;
            if (onDelta) onDelta('reasoning', delta.reasoning_content);
          }
          if (typeof delta.content === 'string' && delta.content) {
            state.text += delta.content;
            if (onDelta) onDelta('content', delta.content);
          }
        }
      });

      res.on('end', () => {
        // 缺正文时退回思考内容：推理模型可能把 JSON 写在 reasoning 里
        const text = state.text.trim() ? state.text : state.reasoning;
        resolve({
          ok: true,
          text,
          finish: state.finish,
          usage: state.usage,
          fromReasoning: !state.text.trim() && Boolean(state.reasoning.trim()),
          elapsedMs: Date.now() - state.startedAt,
        });
      });

      res.on('error', reject);
    });

    req.on('timeout', () => {
      req.destroy(Object.assign(new Error('上游超时'), { timeout: true }));
    });
    req.on('error', (err) => {
      if (err?.timeout || err?.code === 'ETIMEDOUT') reject(Object.assign(new Error('上游超时'), { timeout: true }));
      else reject(err);
    });

    req.write(payload);
    req.end();
  });
}

/* ─────────────────────────────────────────── 生成 ───────────────────── */

async function handleGenerate(req, res) {
  const ip = clientIp(req);

  if (!CFG.key || !CFG.endpoint) {
    // 没有服务配置就如实说，让前端进入演示模式
    sendJson(res, 200, { ok: false, kind: 'unconfigured' });
    return;
  }

  if (req.method !== 'POST') {
    sendJson(res, 405, { ok: false, kind: 'badinput' });
    return;
  }

  const declared = Number(req.headers['content-length']);
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
    sendJson(res, 413, { ok: false, kind: 'badinput' });
    return;
  }

  if (!rateAllow(ip)) {
    console.error(`[dread] 429 限流 ip=${maskIp(ip)}`);
    sendJson(res, 429, { ok: false, kind: 'ratelimit' });
    return;
  }

  let raw;
  try {
    raw = await readBody(req);
  } catch (err) {
    sendJson(res, err?.tooLarge ? 413 : 400, { ok: false, kind: 'badinput' });
    return;
  }

  let body;
  try {
    body = JSON.parse(raw.toString('utf8'));
  } catch {
    body = null;
  }
  const input = pickInput(body);
  if (!input) {
    sendJson(res, 400, { ok: false, kind: 'badinput' });
    return;
  }

  if (!dailyTake()) {
    console.error(`[dread] 每日额度用尽 day=${beijingDayKey()} cap=${CFG.dailyCap}`);
    sendJson(res, 200, { ok: false, kind: 'quota' });
    return;
  }

  const user = buildUserPrompt(input);
  const started = Date.now();

  let lastFailure = null;
  const attempts = 1 + CFG.retries;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const system = systemPromptFor(input.genre);
    const up = await callUpstream(system, user);

    if (!up.ok) {
      console.error(
        `[dread] 上游失败 attempt=${attempt} kind=${up.kind} status=${up.status} ` +
          `ip=${maskIp(ip)} ms=${Date.now() - started}`
      );
      // 鉴权 / 额度 / 超时重试也没用，直接回报
      sendJson(res, 200, { ok: false, kind: up.kind });
      return;
    }

    const json = extractJson(up.text);
    if (!json) {
      console.error(`[dread] 无法解析 JSON attempt=${attempt} finish=${up.finish} len=${up.text.length}`);
      lastFailure = { ok: false, kind: 'malformed', field: 'root', message: '返回内容不是合法 JSON' };
      continue;
    }

    const checked = validateRecord(json, input);
    if (!checked.ok) {
      console.error(
        `[dread] 校验失败 attempt=${attempt} field=${checked.field} reason=${checked.reason}`
      );
      lastFailure = {
        ok: false,
        kind: checked.reason === 'mirrored' ? 'mirrored-rules' : 'malformed',
        field: checked.field,
        reason: checked.reason,
        message: describeFailure(checked),
      };
      continue;
    }

    console.log(
      `[dread] 200 ok id=${checked.record.id} attempt=${attempt} ` +
        `dim=${input.dimension.id} lvl=${input.difficulty.id} ip=${maskIp(ip)} ` +
        `ms=${Date.now() - started} used=${dailyUsed()}/${CFG.dailyCap}`
    );
    // 打点：非流式（向后兼容接口）也要计入，否则统计只覆盖一半流量
    METRICS.generate.ok += 1;
    noteDuration(METRICS.generate.durations, Date.now() - started);
    if (attempt > 1) METRICS.generate.retried += 1;

    sendJson(res, 200, { ok: true, record: checked.record, attempts: attempt, warnings: contentWarnings(checked.record) });
    return;
  }

  console.error(`[dread] ${attempts} 次尝试均失败 ip=${maskIp(ip)} ms=${Date.now() - started}`);
  METRICS.generate.fail += 1;
  const failKind = String(lastFailure?.kind || 'unknown');
  METRICS.failKinds[failKind] = (METRICS.failKinds[failKind] || 0) + 1;
  sendJson(res, 200, lastFailure ?? { ok: false, kind: 'malformed', message: '生成失败' });
}

/**
 * 流式生成：把"正在干什么"实时推给前端。
 *
 * 事件类型：
 *   stage     阶段切换（组装提示词 / 调用模型 / 解析 / 校验）
 *   log       一行日志（带时间戳的进度、重试、耗时）
 *   reasoning 模型思考增量 —— 这是"黑客帝国滚动代码"的主体
 *   content   正文增量（真正要解析的 JSON）
 *   usage     token 用量
 *   done      最终结果（record）
 *   error     失败原因
 *
 * 为什么用 POST + SSE 而不是 EventSource：EventSource 只能 GET，
 * 而生成要带表单参数。所以前端用 fetch 读流，手工解析 SSE。
 */
async function handleGenerateStream(req, res) {
  const ip = clientIp(req);

  if (!CFG.key || !CFG.endpoint) {
    sendJson(res, 200, { ok: false, kind: 'unconfigured' });
    return;
  }
  if (req.method !== 'POST') {
    sendJson(res, 405, { ok: false, kind: 'badinput' });
    return;
  }
  if (!rateAllow(ip)) {
    sendJson(res, 429, { ok: false, kind: 'ratelimit' });
    return;
  }

  let body;
  try {
    body = JSON.parse((await readBody(req)).toString('utf8'));
  } catch {
    sendJson(res, 400, { ok: false, kind: 'badinput' });
    return;
  }
  const input = pickInput(body);
  if (!input) {
    sendJson(res, 400, { ok: false, kind: 'badinput' });
    return;
  }
  if (!dailyTake()) {
    sendJson(res, 200, { ok: false, kind: 'quota' });
    return;
  }

  // ── SSE 头：必须关掉一切缓冲，否则用户要等到结束才一次性看到 ──
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
    'X-Content-Type-Options': 'nosniff',
  });
  if (typeof res.flushHeaders === 'function') res.flushHeaders();

  let closed = false;
  req.on('close', () => {
    closed = true;
  });

  const started = Date.now();
  const send = (event, data) => {
    if (closed) return;
    try {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    } catch {
      closed = true;
    }
  };
  const log = (text, level = 'info') => send('log', { level, text, t: Date.now() - started });

  try {
    log(`收到请求 · ${input.genre.name} · 维度 ${input.dimension.name} · 难度 ${input.difficulty.label}`);
    log(`地点 ${input.place.name} · ${input.genre.sourceLabel} ${input.fear} · 目标 ${input.task}`);

    const user = buildUserPrompt(input);
    const system = systemPromptFor(input.genre);
    send('stage', { name: 'prompt', label: '01 世界观与提示词构建', detail: `${user.length} 字` });
    log(`系统提示词 ${system.length} 字 / 用户提示词 ${user.length} 字`);
    log(`上游 ${CFG.model} · 温度 ${CFG.temperature} · ${CFG.maxTokens > 0 ? `max_tokens ${CFG.maxTokens}` : '不限制输出长度'}`);
    log('开始调用模型，思考过程会实时滚在这里…');

    const attempts = 1 + CFG.retries;
    let lastFailure = null;

    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      if (closed) return;
      if (attempt > 1) {
        // 重试不能只说"上一次不合格"——把具体哪一项不合格带出来，
        // 用户才知道这次等待是在补什么
        const why = lastFailure ? lastFailure.message : '上一次结构不合格';
        send('stage', { name: 'retry', label: `第 ${attempt} 次尝试`, detail: why });
        log(`第 ${attempt} 次尝试开始（上次：${why}）`, 'warn');
      }

      let reasoningChars = 0;
      let contentChars = 0;
      let up;
      try {
        send('stage', { name: 'model', label: '02 规则·人物·分支推演', detail: CFG.model });
        up = await streamUpstream({
          system,
          user,
          onDelta: (kind, delta) => {
            if (kind === 'reasoning') {
              reasoningChars += delta.length;
              send('reasoning', { delta });
            } else {
              contentChars += delta.length;
              send('content', { delta });
            }
          },
          onUsage: (usage) => send('usage', usage),
        });
      } catch (err) {
        const kind = err?.timeout ? 'timeout' : err?.status === 401 || err?.status === 403 ? 'auth' : 'network';
        console.error(`[dread] 流式上游失败 attempt=${attempt} kind=${kind} msg=${String(err?.message || err).slice(0, 160)}`);
        log(`上游失败：${kind}`, 'error');
        send('error', { kind, message: kind === 'timeout' ? '模型响应超时' : '模型通道异常' });
        return;
      }

      send('stage', { name: 'parse', label: '03 副本结构化解析', detail: `思考 ${reasoningChars} 字 / 正文 ${contentChars} 字` });
      log(`模型返回完毕 · 思考 ${reasoningChars} 字 · 正文 ${contentChars} 字 · ${(up.elapsedMs / 1000).toFixed(1)}s`);
      if (up.fromReasoning) log('正文为空，改从思考内容里提取结构', 'warn');

      const json = extractJson(up.text);
      if (!json) {
        log('没解析出 JSON，准备重试', 'error');
        lastFailure = { ok: false, kind: 'unparsable', message: '返回内容不是合法 JSON' };
        continue;
      }

      send('stage', { name: 'validate', label: '04 逻辑与可达性校验' });
      let checked = validateRecord(json, input);
      let salvageNotes = null;

      /**
       * 校验不过时先试一次"保守修正"：只截掉超量的、去掉重复的规则，
       * 绝不替模型编内容。救得回来就不必让用户白等两分钟。
       */
      if (!checked.ok) {
        const salvaged = salvageRecord(json, input);
        if (salvaged) {
          const again = validateRecord(salvaged.raw, input);
          if (again.ok) {
            log(`校验未通过（${describeFailure(checked)}），已自动修正：${salvaged.notes.join('；')}`, 'warn');
            send('stage', { name: 'salvage', label: '自动修正', detail: salvaged.notes.join('；') });
            checked = again;
            salvageNotes = salvaged.notes;
          }
        }
      }

      if (!checked.ok) {
        log(`校验未通过：${describeFailure(checked)}（字段 ${checked.field}）`, 'error');
        lastFailure = {
          ok: false,
          kind: checked.reason === 'mirrored' ? 'mirrored-rules' : 'malformed',
          field: checked.field,
          reason: checked.reason,
          message: describeFailure(checked),
        };
        continue;
      }

      log(`校验通过 · 规则 ${checked.record.rules.length} 条 · 实体 ${checked.record.entities.length} 个 · 结局 ${checked.record.endings.length} 个`, 'ok');
      send('stage', { name: 'done', label: '05 文本成稿（配图队列中）', detail: `${((Date.now() - started) / 1000).toFixed(1)}s` });
      log(`总耗时 ${((Date.now() - started) / 1000).toFixed(1)}s · 第 ${attempt} 次尝试通过`, 'ok');
      // 打点：成功、耗时、是否修正/重试
      METRICS.generate.ok += 1;
      noteDuration(METRICS.generate.durations, Date.now() - started);
      if (salvageNotes) METRICS.generate.salvaged += 1;
      if (attempt > 1) METRICS.generate.retried += 1;

      send('done', {
        record: checked.record,
        attempts: attempt,
        elapsedMs: Date.now() - started,
        salvaged: salvageNotes,
        warnings: contentWarnings(checked.record),
      });
      return;
    }

    console.error(`[dread] 流式生成 ${attempts} 次均失败 ip=${maskIp(ip)}`);
    // 失败打点：记下最后一次失败的类型，便于区分"模型通道"和"校验不合格"
    METRICS.generate.fail += 1;
    const failKind = String(lastFailure?.kind || 'unknown');
    METRICS.failKinds[failKind] = (METRICS.failKinds[failKind] || 0) + 1;
    send('error', lastFailure || { kind: 'malformed', message: '生成失败' });
  } catch (err) {
    console.error(`[dread] 流式生成异常: ${String(err?.message || err).slice(0, 200)}`);
    send('error', { kind: 'server', message: '服务端异常' });
  } finally {
    if (!closed) {
      try {
        res.end();
      } catch {
        /* ignore */
      }
    }
  }
}

/* ─────────────────────────────────────────── 元数据 ─────────────────── */

function handleMeta(req, res) {
  sendJson(res, 200, {
    ok: true,
    schemaVersion: 1,
    dimensions: dimensionBrief(),
    genres: genreBrief(),
    difficulties: difficultyBrief(),
    defaultDimension: 'reality',
    defaultDifficulty: DEFAULT_DIFFICULTY,
    fears: FEAR_SOURCES,
    styles: STYLES,
    sizes: SIZES,
    types: TYPES,
    tasks: TASKS,
    places: PLACES.map((p) => p.name),
  });
}

function handleHealth(req, res) {
  sendJson(res, 200, {
    ok: true,
    configured: Boolean(CFG.key && CFG.endpoint),
    model: CFG.model,
    maxTokens: CFG.maxTokens > 0 ? CFG.maxTokens : 'upstream-default',
    dailyUsed: dailyUsed(),
    dailyCap: CFG.dailyCap,
    dimensions: dimensionBrief().length,
    imageQueueLength: imageQueue.length + (imageWorkerRunning ? 1 : 0),
  });
}

/* ─────────────────────────────────────────── 账号 ───────────────────── */

function handleAuthConfig(req, res) {
  sendJson(res, 200, {
    ok: true,
    register: true,
    linuxdo: OAUTH.enabled,
    images: IMAGE.enabled,
  });
}

async function readJsonBody(req, res, { maxBytes = MAX_BODY_BYTES } = {}) {
  const declared = Number(req.headers['content-length']);
  if (Number.isFinite(declared) && declared > maxBytes) {
    sendJson(res, 413, { ok: false, kind: 'badinput', message: '请求体过大' });
    return undefined;
  }
  let raw;
  try {
    raw = await readBody(req, maxBytes);
  } catch (err) {
    sendJson(res, err?.tooLarge ? 413 : 400, { ok: false, kind: 'badinput', message: '请求体读取失败' });
    return undefined;
  }
  try {
    return JSON.parse(raw.toString('utf8'));
  } catch {
    sendJson(res, 400, { ok: false, kind: 'badinput', message: '不是合法 JSON' });
    return undefined;
  }
}

/** 若当前浏览器带有游客身份，将其副本/分享/战绩过户到正式账号 */
function adoptCurrentGuest(req, targetUser) {
  const guest = readGuestUser(req);
  if (!guest || guest.id === targetUser.id) return { adopted: false, cases: 0, shares: 0, plays: 0 };
  const moved = adoptGuestData(guest.id, targetUser.id);
  if (moved.cases || moved.plays || moved.shares) {
    console.log(
      `[dread] 游客数据转正 from=${guest.username} to=${targetUser.username} cases=${moved.cases} plays=${moved.plays} shares=${moved.shares}`
    );
  }
  return { adopted: true, ...moved };
}

async function handleRegister(req, res) {
  if (!sameOriginOk(req)) {
    sendJson(res, 403, { ok: false, kind: 'forbidden' });
    return;
  }
  const body = await readJsonBody(req, res);
  if (body === undefined) return;

  const result = registerUser({ username: body.username, email: body.email, password: body.password });
  if (!result.ok) {
    sendJson(res, 400, { ok: false, kind: 'register-failed', message: result.error });
    return;
  }

  const migrated = adoptCurrentGuest(req, result.user);
  const { token } = issueSession(result.user, { ip: clientIp(req), userAgent: req.headers['user-agent'] });
  const secure = isSecureRequest(req);
  const cookies = migrated.adopted
    ? [sessionCookie(token, { secure }), clearGuestCookie()]
    : sessionCookie(token, { secure });
  sendJsonWith(
    res,
    200,
    {
      ok: true,
      migratedCases: migrated.cases,
      user: {
        id: result.user.id,
        username: result.user.username,
        displayName: result.user.display_name || result.user.username,
        avatarUrl: result.user.avatar_url,
      },
    },
    { 'Set-Cookie': cookies }
  );
  console.log(`[dread] 注册成功 user=${result.user.username} ip=${maskIp(clientIp(req))}`);
}

async function handleLogin(req, res) {
  if (!sameOriginOk(req)) {
    sendJson(res, 403, { ok: false, kind: 'forbidden' });
    return;
  }
  const body = await readJsonBody(req, res);
  if (body === undefined) return;

  const result = loginUser({ username: body.username, password: body.password });
  if (!result.ok) {
    // 登录失败不做区分提示，也不写用户名日志
    sendJson(res, 401, { ok: false, kind: 'login-failed', message: result.error });
    return;
  }

  touchLogin(result.user.id);
  const migrated = adoptCurrentGuest(req, result.user);
  const { token } = issueSession(result.user, { ip: clientIp(req), userAgent: req.headers['user-agent'] });
  const secure = isSecureRequest(req);
  const cookies = migrated.adopted
    ? [sessionCookie(token, { secure }), clearGuestCookie()]
    : sessionCookie(token, { secure });
  sendJsonWith(
    res,
    200,
    {
      ok: true,
      migratedCases: migrated.cases,
      user: {
        id: result.user.id,
        username: result.user.username,
        displayName: result.user.display_name || result.user.username,
        avatarUrl: result.user.avatar_url,
      },
    },
    { 'Set-Cookie': cookies }
  );
  console.log(`[dread] 登录成功 user=${result.user.username} ip=${maskIp(clientIp(req))}`);
}

/** 会话 token 的哈希（与 auth.mjs 内部一致，用于保留当前会话） */
function sha256Hex(value) {
  return createHash('sha256').update(value).digest('hex');
}

function handleLogout(req, res) {
  destroySession(req);
  sendJsonWith(res, 200, { ok: true }, { 'Set-Cookie': clearCookie() });
}

/** 改密码：要登录，要验旧密码，成功后踢掉其它设备的会话 */
async function handlePasswordChange(req, res) {
  if (!sameOriginOk(req)) {
    sendJson(res, 403, { ok: false, kind: 'forbidden' });
    return;
  }
  const user = currentUser(req);
  if (!user) {
    sendJson(res, 401, { ok: false, kind: 'need-login', message: '请先登录' });
    return;
  }
  const body = await readJsonBody(req, res);
  if (body === undefined) return;

  // 保留当前会话：改完密码不该把自己踢下线
  const token = readCookie(req, SESSION_COOKIE);
  const keepTokenHash = token ? sha256Hex(token) : null;

  const result = changePassword({
    userId: user.id,
    currentPassword: body?.currentPassword,
    newPassword: body?.newPassword,
    keepTokenHash,
  });
  if (!result.ok) {
    sendJson(res, 400, { ok: false, kind: 'password-failed', message: result.error });
    return;
  }
  console.log(`[dread] 改密码 user=${user.username} 吊销其它会话 ${result.revokedSessions} 个`);
  sendJson(res, 200, { ok: true, revokedSessions: result.revokedSessions });
}

/**
 * POST /api/account/recovery —— 生成一枚恢复码（要登录）。
 *
 * 原文只在这里返回一次，之后库里只有哈希。生成新的会顶掉旧的，
 * 所以不存在"旧码还能用"的模糊状态。
 */
async function handleRecoveryIssue(req, res) {
  if (!sameOriginOk(req)) {
    sendJson(res, 403, { ok: false, kind: 'forbidden' });
    return;
  }
  const user = currentUser(req);
  if (!user) {
    sendJson(res, 401, { ok: false, kind: 'need-login', message: '请先登录' });
    return;
  }
  if (!recoveryRateAllow(clientIp(req))) {
    sendJson(res, 429, { ok: false, kind: 'ratelimit', message: '操作太频繁，稍后再试' });
    return;
  }

  const result = issueRecoveryCode(user.id);
  if (!result.ok) {
    sendJson(res, 400, { ok: false, kind: 'recovery-failed', message: result.error });
    return;
  }
  console.log(`[dread] 生成恢复码 user=${user.username}`);
  sendJson(res, 200, { ok: true, code: result.code });
}

/**
 * POST /api/auth/recover —— 用恢复码重设密码（公开接口）。
 *
 * 这是唯一不需要登录就能改密码的入口，所以三道闸：
 * 同源、按 IP 限流、失败提示不区分原因。
 */
async function handleRecover(req, res) {
  if (!sameOriginOk(req)) {
    sendJson(res, 403, { ok: false, kind: 'forbidden' });
    return;
  }
  if (!recoveryRateAllow(clientIp(req))) {
    sendJson(res, 429, { ok: false, kind: 'ratelimit', message: '尝试太频繁，请稍后再试' });
    return;
  }
  const body = await readJsonBody(req, res);
  if (body === undefined) return;

  const result = recoverWithCode({
    username: body?.username,
    code: body?.code,
    newPassword: body?.newPassword,
  });
  if (!result.ok) {
    // 不写用户名日志：这条路径专门被暴力尝试
    sendJson(res, 400, { ok: false, kind: 'recover-failed', message: result.error });
    return;
  }
  console.log(`[dread] 用恢复码重设密码 user=${result.username} 吊销会话 ${result.revokedSessions} 个`);
  sendJson(res, 200, { ok: true, revokedSessions: result.revokedSessions });
}

function handleMe(req, res) {
  const user = currentUser(req);
  // 告诉前端这个账号有没有本地密码：linux.do 账号没有，改密码表单要区别对待
  const hasPassword = user ? Boolean(findUserById(user.id)?.password_hash) : false;
  sendJson(res, 200, { ok: true, user: user ? { ...user, hasPassword } : null });
}

/* ─────────────────────────────────────────── linux.do OAuth ─────────── */

function handleLinuxdoStart(req, res) {
  if (!OAUTH.enabled) {
    sendJson(res, 200, { ok: false, kind: 'oauth-disabled', message: 'linux.do 登录尚未配置' });
    return;
  }
  const state = base64url(randomBytes(24));
  const verifier = base64url(randomBytes(32));
  const challenge = base64url(createHash('sha256').update(verifier).digest());

  saveOauthState({ state, codeVerifier: verifier });
  redirect(res, buildAuthorizeUrl({ config: OAUTH, state, codeChallenge: challenge }));
}

async function handleLinuxdoCallback(req, res, query) {
  if (!OAUTH.enabled) {
    redirect(res, '/?login=oauth-disabled');
    return;
  }
  const state = query.get('state') || '';
  const code = query.get('code') || '';
  const error = query.get('error');

  if (error) {
    // 把 linux.do 给的原因带回去：最常见的是 redirect_uri_mismatch
    // （应用后台填的回调地址和我们对不上），只提示"已取消"会误导排查方向
    redirect(res, `/?login=denied&reason=${encodeURIComponent(String(error))}`);
    return;
  }
  const saved = (() => {
    try {
      return takeOauthState(state);
    } catch {
      return null;
    }
  })();
  if (!saved || !code) {
    redirect(res, '/?login=state-invalid');
    return;
  }

  try {
    const tokens = await exchangeCode({ config: OAUTH, code, codeVerifier: saved.code_verifier });
    const info = await fetchUserinfo({ config: OAUTH, accessToken: tokens.access_token });
    const profile = normalizeProfile(info);

    // 三种情况：已绑定的直接登录；邮箱撞上已有本地账号就绑定；否则新建
    let user = findUserByLinuxdoSub(profile.sub);
    if (!user && profile.email) {
      const byEmail = findUserByUsername(profile.email) || null;
      if (byEmail && !byEmail.linuxdo_sub) {
        user = bindLinuxdo(byEmail.id, { sub: profile.sub, avatarUrl: profile.avatarUrl, displayName: profile.displayName });
      }
    }
    if (!user) {
      let username = profile.username || `linuxdo_${profile.sub.slice(0, 8)}`;
      if (findUserByUsername(username)) username = `${username}_${profile.sub.slice(0, 4)}`;
      user = createUser({
        username,
        email: null, // 不用 linux.do 邮箱占用本地唯一键，避免和已注册邮箱冲突
        passwordHash: null,
        displayName: profile.displayName,
        linuxdoSub: profile.sub,
        avatarUrl: profile.avatarUrl,
      });
    }

    touchLogin(user.id);
    const migrated = adoptCurrentGuest(req, user);
    const { token } = issueSession(user, { ip: clientIp(req), userAgent: req.headers['user-agent'] });
    const secure = isSecureRequest(req);
    const cookies = migrated.adopted
      ? [sessionCookie(token, { secure }), clearGuestCookie()]
      : sessionCookie(token, { secure });
    redirect(res, '/?login=ok', { 'Set-Cookie': cookies });
    console.log(`[dread] linux.do 登录成功 user=${user.username}`);
  } catch (err) {
    console.error(`[dread] linux.do 登录失败: ${String(err?.message || err).slice(0, 200)}`);
    redirect(res, '/?login=failed');
  }
}

/* ─────────────────────────────────────────── 副本（按用户隔离）─────── */

function handleCasesList(req, res, user, isGuest = false) {
  const items = listCases(user.id, 60);
  sendJson(res, 200, { ok: true, cases: items, guest: isGuest });
}

async function handleCasesCreate(req, res, user, isGuest = false) {
  if (!sameOriginOk(req)) {
    sendJson(res, 403, { ok: false, kind: 'forbidden' });
    return;
  }
  const body = await readJsonBody(req, res);
  if (body === undefined) return;
  const record = body?.record;
  if (!record || typeof record !== 'object' || !record.title) {
    sendJson(res, 400, { ok: false, kind: 'badinput', message: '缺少副本内容' });
    return;
  }

  /**
   * 续作可以挂到前作上。
   *
   * 只认"属于同一个人的父副本"：别人的 key 传进来当父节点，
   * 会变成一条指向不存在副本的链接，系列查询就拿不到了——
   * 这里显式校验，避免把用户数据串起来。
   */
  let parentKey = null;
  if (typeof body.parentKey === 'string' && body.parentKey.trim()) {
    const candidate = findCaseForUser(body.parentKey.trim(), user.id);
    // findCaseForUser 返回的是展开后的 record（带 caseKey），不是原始行
    if (candidate?.caseKey) parentKey = candidate.caseKey;
  }

  const caseKey = uuid();
  insertCase({ caseKey, userId: user.id, record, parentKey });
  console.log(
    `[dread] 保存副本 user=${user.username}${isGuest ? '(游客)' : ''} key=${caseKey}${parentKey ? ` parent=${parentKey}` : ''}`
  );
  sendJson(res, 200, { ok: true, caseKey, parentKey });
}

function handleCaseDelete(req, res, user, caseKey) {
  const { removed, files } = deleteCaseForUser(caseKey, user.id);
  // 图片文件不在库里，行删完就查不到了，所以由 db 层先把路径带出来
  let removedFiles = 0;
  for (const rel of files) {
    try {
      const abs = normalize(join(IMAGE_DIR, rel));
      if (abs.startsWith(IMAGE_DIR + sep) && existsSync(abs)) {
        unlinkSync(abs);
        removedFiles += 1;
      }
    } catch {
      /* 单个文件删不掉不影响副本已经删掉这件事 */
    }
  }
  sendJson(res, 200, { ok: true, removed, removedFiles });
}

/* ─────────────────────────────────────────── 配图 ───────────────────── */

/**
 * 同副本同目标的在途生图去重（singleflight）。
 * 自动配图刚发出去、用户又点了重画时，共享同一次上游请求，避免重复扣额度和打爆单并发上游。
 */
const inflightImages = new Map();

/**
 * 进程内串行生图队列（concurrency=1）。
 * 前端触发批量配图后立即返回 202，服务端在后台逐张落盘；
 * 用户切去试玩、切页面或手机切后台都不会打断剩余配图。
 */
const imageQueue = [];
const queuedImageKeys = new Set();
let imageWorkerRunning = false;
let currentImageJobPromise = null;

function targetKindFor(record, target) {
  if (target.startsWith('entity-')) return record.genre === 'horror' || !record.genre ? '怪物' : '角色/实体';
  if (target === 'prop') return '道具';
  return '场景';
}

async function executeIllustrateTarget({ user, ip, caseKey, target, record, prompt }) {
  const flightKey = `${user.id}:${caseKey}:${target}`;
  const existing = inflightImages.get(flightKey);
  if (existing) {
    const shared = await existing;
    return shared.ok ? { ...shared, coalesced: true } : shared;
  }

  const kind = targetKindFor(record, target);
  const quota = imageQuotaTake(user.id, ip);
  if (!quota.ok) {
    const message =
      quota.reason === 'hourly'
        ? '配图太频繁了，休息一会儿再试（每小时有上限）。'
        : '今天的配图额度用完了，明天再来（登录后额度更高）。';
    upsertImage({ caseKey, target, kind, label: target, prompt, file: null, mime: null, status: 'failed', error: message });
    return { ok: false, kind: 'image-quota', target, message };
  }

  const started = Date.now();
  const task = (async () => {
    try {
      const { buffer, mime } = await generateImage({ config: IMAGE, prompt });
      const { rel } = saveImage({ rootDir: IMAGE_DIR, caseKey, target, buffer, mime });
      upsertImage({
        caseKey,
        target,
        kind,
        label: target,
        prompt,
        file: rel,
        mime,
        status: 'ready',
      });
      console.log(`[dread] 配图成功 user=${user.username} key=${caseKey} target=${target} ms=${Date.now() - started}`);
      METRICS.image.ok += 1;
      noteDuration(METRICS.image.durations, Date.now() - started);
      return { ok: true, target, url: `/media/${caseKey}/${target}`, kind, mime };
    } catch (err) {
      console.error(`[dread] 配图失败 user=${user.username} key=${caseKey} target=${target}: ${String(err?.message || err).slice(0, 200)}`);
      METRICS.image.fail += 1;
      upsertImage({ caseKey, target, kind, label: target, prompt, file: null, mime: null, status: 'failed', error: '生成失败' });
      return { ok: false, kind: 'image-failed', target, message: '这张图没画出来，可以单独重试' };
    } finally {
      inflightImages.delete(flightKey);
    }
  })();

  inflightImages.set(flightKey, task);
  return task;
}

async function pumpImageQueue() {
  if (imageWorkerRunning) return;
  imageWorkerRunning = true;
  try {
    while (imageQueue.length > 0 && !shuttingDown) {
      const job = imageQueue.shift();
      if (!job) continue;
      const key = `${job.caseKey}:${job.target}`;
      try {
        currentImageJobPromise = executeIllustrateTarget(job);
        await currentImageJobPromise;
      } catch (err) {
        console.error(`[dread] 后台配图队列异常 key=${job.caseKey} target=${job.target}: ${String(err?.message || err).slice(0, 160)}`);
      } finally {
        currentImageJobPromise = null;
        queuedImageKeys.delete(key);
      }
    }
  } finally {
    imageWorkerRunning = false;
  }
}

function resumePendingImages() {
  const rows = listPendingImages();
  if (!rows.length) return;
  const cutoff = Date.now() - 60 * 60 * 1000;
  let resumed = 0;
  let expired = 0;
  for (const row of rows) {
    const createdMs = Date.parse(row.created_at || '');
    const fresh = Number.isFinite(createdMs) && createdMs >= cutoff;
    let record = null;
    try {
      record = JSON.parse(row.record);
    } catch {
      record = null;
    }
    const prompt = row.prompt || (record ? buildImagePrompt(record, row.target) : null);
    if (!IMAGE.enabled || !fresh || !record || !prompt) {
      upsertImage({
        caseKey: row.case_key,
        target: row.target,
        kind: row.kind || '场景',
        label: row.label || row.target,
        prompt: prompt || '',
        file: null,
        mime: null,
        status: 'failed',
        error: '服务重启中断，可点击重画',
      });
      expired += 1;
      continue;
    }
    const qKey = `${row.case_key}:${row.target}`;
    if (!queuedImageKeys.has(qKey)) {
      queuedImageKeys.add(qKey);
      imageQueue.push({
        user: { id: row.user_id, username: row.username },
        ip: '127.0.0.1',
        caseKey: row.case_key,
        target: row.target,
        record,
        prompt,
      });
      resumed += 1;
    }
  }
  if (resumed) {
    console.log(`[dread] 启动恢复 ${resumed} 个未完成配图任务`);
    pumpImageQueue().catch(() => {});
  }
  if (expired) {
    console.log(`[dread] 清理 ${expired} 个过期 pending 配图任务`);
  }
}

/** 运行期看门狗：每 2 分钟扫描，清理超过 10 分钟且已不在内存队列/在途请求里的孤儿 pending */
function sweepStalePendingImages() {
  const rows = listPendingImages();
  if (!rows.length) return;
  const staleCutoff = Date.now() - 10 * 60 * 1000;
  let cleaned = 0;
  for (const row of rows) {
    const qKey = `${row.case_key}:${row.target}`;
    const flightKey = `${row.user_id}:${row.case_key}:${row.target}`;
    if (queuedImageKeys.has(qKey) || inflightImages.has(flightKey)) continue;
    const createdMs = Date.parse(row.created_at || '');
    if (Number.isFinite(createdMs) && createdMs > staleCutoff) continue;
    upsertImage({
      caseKey: row.case_key,
      target: row.target,
      kind: row.kind || '场景',
      label: row.label || row.target,
      prompt: row.prompt || '',
      file: null,
      mime: null,
      status: 'failed',
      error: '后台绘制超时中断，可点击重画',
    });
    cleaned += 1;
  }
  if (cleaned) {
    console.log(`[dread] 看门狗清理 ${cleaned} 个卡住的 pending 配图任务`);
  }
}

async function handleIllustrateBatch(req, res, user, caseKey) {
  if (!sameOriginOk(req)) {
    sendJson(res, 403, { ok: false, kind: 'forbidden' });
    return;
  }
  const body = await readJsonBody(req, res);
  if (body === undefined) return;

  const record = findCaseForUser(caseKey, user.id);
  if (!record) {
    sendJson(res, 404, { ok: false, kind: 'not-found' });
    return;
  }
  if (!IMAGE.enabled) {
    sendJson(res, 200, { ok: false, kind: 'images-disabled', message: '生图通道未配置' });
    return;
  }

  const force = Boolean(body?.force);
  const existingMap = new Map(listImages(caseKey).map((item) => [item.target, item]));
  const planned = planImages(record, IMAGE.maxImages);
  const ip = clientIp(req);
  const queued = [];

  for (const item of planned) {
    const prev = existingMap.get(item.target);
    if (!force && prev && prev.status === 'ready') continue;
    const prompt = buildImagePrompt(record, item.target);
    if (!prompt) continue;
    const kind = targetKindFor(record, item.target);
    const qKey = `${caseKey}:${item.target}`;
    if (!queuedImageKeys.has(qKey)) {
      upsertImage({
        caseKey,
        target: item.target,
        kind,
        label: item.label || item.target,
        prompt,
        file: prev?.file || null,
        mime: prev?.mime || null,
        status: 'pending',
        error: null,
      });
      queuedImageKeys.add(qKey);
      imageQueue.push({ user, ip, caseKey, target: item.target, record, prompt });
    }
    queued.push(item.target);
  }

  if (queued.length > 0) {
    pumpImageQueue().catch(() => {});
  }

  sendJson(res, 202, {
    ok: true,
    queued,
    queueLength: imageQueue.length + (imageWorkerRunning ? 1 : 0),
    images: listImages(caseKey),
  });
}

async function handleIllustrate(req, res, user, isGuest = false) {
  if (!sameOriginOk(req)) {
    sendJson(res, 403, { ok: false, kind: 'forbidden' });
    return;
  }
  const body = await readJsonBody(req, res);
  if (body === undefined) return;

  const caseKey = String(body?.caseKey || '');
  const target = String(body?.target || '');
  if (!caseKey || !target) {
    sendJson(res, 400, { ok: false, kind: 'badinput', message: '缺少 caseKey 或 target' });
    return;
  }

  // 关键：必须带 user_id 查，别人的副本画不了。
  // 这一步放在「生图通道是否可用」之前——否则未配置时先返回 images-disabled，
  // 越权检查永远跑不到，两个分支会互相遮蔽（测试里抓到过）。
  const record = findCaseForUser(caseKey, user.id);
  if (!record) {
    sendJson(res, 404, { ok: false, kind: 'not-found' });
    return;
  }

  if (!IMAGE.enabled) {
    sendJson(res, 200, { ok: false, kind: 'images-disabled', message: '生图通道未配置' });
    return;
  }

  const allowed = planImages(record, IMAGE.maxImages).map((t) => t.target);
  if (!allowed.includes(target)) {
    sendJson(res, 400, { ok: false, kind: 'badinput', message: '这个配图目标不在计划内' });
    return;
  }

  const prompt = buildImagePrompt(record, target);
  if (!prompt) {
    sendJson(res, 400, { ok: false, kind: 'badinput', message: '这个目标没有可用的画面描述' });
    return;
  }

  const outcome = await executeIllustrateTarget({ user, ip: clientIp(req), caseKey, target, record, prompt });
  sendJson(res, 200, outcome);
}

/** /media/<caseKey>/<target>：必须是自己的副本（登录用户或本浏览器的游客身份） */
async function serveMedia(req, res, pathname) {
  const actor = resolveActor(req, res);
  const user = actor.user;
  if (!user) {
    sendJson(res, 401, { ok: false, kind: 'need-login' });
    return;
  }
  const rest = pathname.slice('/media/'.length).split('/');
  const caseKey = decodeURIComponent(rest[0] || '');
  const target = decodeURIComponent(rest[1] || '');
  if (!caseKey || !target || rest.length > 2) {
    sendJson(res, 400, { ok: false, kind: 'badpath' });
    return;
  }

  const owned = findCaseForUser(caseKey, user.id);
  if (!owned) {
    sendJson(res, 404, { ok: false, kind: 'not-found' });
    return;
  }
  const image = findImage(caseKey, target);
  if (!image || image.status !== 'ready' || !image.file) {
    sendJson(res, 404, { ok: false, kind: 'not-found' });
    return;
  }

  const filePath = normalize(join(IMAGE_DIR, image.file));
  if (!filePath.startsWith(IMAGE_DIR + sep) || !existsSync(filePath)) {
    sendJson(res, 404, { ok: false, kind: 'not-found' });
    return;
  }
  const buf = await readFile(filePath);
  res.writeHead(200, {
    'Content-Type': image.mime || 'image/webp',
    'Content-Length': buf.length,
    // 私有内容：只许浏览器自己缓存，不许中间代理缓存
    'Cache-Control': 'private, max-age=86400',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(buf);
}

/* ─────────────────────────────────────────── 对局记录 ───────────────── */

// 必须和 src/play-engine.mjs 的 ACTIONS 对齐：漏一个，那一局就记不上（静默 400）
const PLAY_ACTIONS = new Set(['observe', 'follow', 'force', 'careful', 'bold']);
const PLAY_ENDINGS = new Set(['best', 'normal', 'bad', 'lost']);

function toCount(value, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  const int = Math.trunc(n);
  if (int < 0 || int > max) return null;
  return int;
}

async function handlePlayCreate(req, res, user) {
  if (!sameOriginOk(req)) {
    sendJson(res, 403, { ok: false, kind: 'forbidden' });
    return;
  }
  const body = await readJsonBody(req, res);
  if (body === undefined) return;

  const choices = Array.isArray(body?.choices) ? body.choices : null;
  if (!choices || choices.length < 1 || choices.length > 64) {
    sendJson(res, 400, { ok: false, kind: 'badinput', message: '选择序列不合法' });
    return;
  }
  if (!choices.every((id) => PLAY_ACTIONS.has(String(id)))) {
    sendJson(res, 400, { ok: false, kind: 'badinput', message: '出现了未知行动' });
    return;
  }
  const endingKind = String(body?.endingKind || '');
  if (!PLAY_ENDINGS.has(endingKind)) {
    sendJson(res, 400, { ok: false, kind: 'badinput', message: '结局类型不合法' });
    return;
  }

  const turns = toCount(body?.turns, 1000);
  const clue = toCount(body?.clue, 100);
  const sanity = toCount(body?.sanity, 100);
  const timeLeft = toCount(body?.timeLeft, 1000);
  if (turns === null || clue === null || sanity === null || timeLeft === null) {
    sendJson(res, 400, { ok: false, kind: 'badinput', message: '结算数值不合法' });
    return;
  }

  // caseKey 要么为空（本地样例），要么必须是自己的副本 ——
  // 否则别人可以把对局记录挂到你的副本上，把战绩统计污染掉。
  // 例外：分享链接的持有者可以用 shareToken 记一局（分享出去就是为了让人玩）。
  let caseKey = body?.caseKey ? String(body.caseKey) : null;
  const shareToken = body?.shareToken ? String(body.shareToken) : null;
  // 每日副本：不接受任何 caseKey（全站同一份，由前端按日期确定内容）
  const challengeDay = body?.challengeDay ? String(body.challengeDay) : null;
  if (challengeDay) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(challengeDay)) {
      sendJson(res, 400, { ok: false, kind: 'badinput', message: '日期格式不对' });
      return;
    }
    /**
     * 允许"昨天"的每日副本在零点后 10 分钟内结算。
     * 23:58 开局、00:01 结束的玩家不该因为跨天白玩一局。
     */
    const today = beijingDayKey();
    const yesterday = beijingDayKey(Date.now() - 24 * 3600 * 1000);
    const graceYesterday = challengeDay === yesterday && beijingMinuteOfDay() < 10;
    if (challengeDay !== today && !graceYesterday) {
      sendJson(res, 400, { ok: false, kind: 'badinput', message: '只能记录今天的每日副本' });
      return;
    }
    if (caseKey || shareToken) {
      sendJson(res, 400, { ok: false, kind: 'badinput', message: '每日副本不能挂到具体副本上' });
      return;
    }
  } else if (caseKey) {
    const owned = findCaseForUser(caseKey, user.id);
    if (!owned) {
      sendJson(res, 404, { ok: false, kind: 'not-found' });
      return;
    }
  } else if (shareToken) {
    const shared = findSharePayload(shareToken);
    if (!shared) {
      sendJson(res, 404, { ok: false, kind: 'not-found' });
      return;
    }
    caseKey = shared.caseKey;
  }

  const id = insertPlay({
    caseKey,
    challengeDay,
    userId: user.id,
    recordId: clip(body?.recordId, 24),
    title: clip(body?.title, 60),
    difficulty: clip(body?.difficulty, 12),
    choices,
    turns,
    clue,
    sanity,
    timeLeft,
    endingKind,
    endingTitle: clip(body?.endingTitle, 40),
  });

  sendJson(res, 200, { ok: true, id });
}

function handlePlayList(req, res, user, caseKey, shareToken, day) {
  // 每日副本：按天返回"我的记录 + 全站战况"
  if (day) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) {
      sendJson(res, 400, { ok: false, kind: 'badinput' });
      return;
    }
    sendJson(res, 200, {
      ok: true,
      day,
      plays: listPlaysByDay(user.id, day),
      daily: dailyStats(day),
      best: bestPlayForDay(user.id, day),
    });
    return;
  }

  // 分享页上玩的人没有 caseKey，用 token 反解
  let resolved = caseKey;
  if (!resolved && shareToken) {
    const shared = findSharePayload(shareToken);
    if (!shared) {
      sendJson(res, 404, { ok: false, kind: 'not-found' });
      return;
    }
    resolved = shared.caseKey;
  }

  const plays = listPlays(user.id, { caseKey: resolved, limit: 30 });
  sendJson(res, 200, {
    ok: true,
    plays,
    stats: resolved ? playStats(user.id, resolved) : null,
    popularity: resolved ? casePopularity(resolved) : null,
    unlocked: resolved ? unlockedEndings(user.id, resolved) : [],
    best: resolved ? bestPlayForCase(user.id, resolved) : null,
  });
}

/* ─────────────────────────────────────────── 编辑副本 ───────────────── */

/** 允许在页面里直接改的字段。故意不含 place/dimension 等会改编号与封面的参数。 */
const EDITABLE_FIELDS = ['title', 'intro', 'task', 'mechanism', 'truth', 'reward', 'cost', 'rules', 'locations', 'timeline', 'clues'];

async function handleCaseUpdate(req, res, user, caseKey) {
  if (!sameOriginOk(req)) {
    sendJson(res, 403, { ok: false, kind: 'forbidden' });
    return;
  }
  const body = await readJsonBody(req, res);
  if (body === undefined) return;

  const existing = findCaseForUser(caseKey, user.id);
  if (!existing) {
    sendJson(res, 404, { ok: false, kind: 'not-found' });
    return;
  }

  // 只取白名单字段，其余一律忽略（客户端塞什么进来都没用）
  const patch = {};
  for (const field of EDITABLE_FIELDS) {
    if (body && Object.prototype.hasOwnProperty.call(body, field)) patch[field] = body[field];
  }
  if (!Object.keys(patch).length) {
    sendJson(res, 400, { ok: false, kind: 'badinput', message: '没有可更新的字段' });
    return;
  }

  const merged = { ...existing, ...patch };
  const input = pickInput({
    genre: merged.genre,
    dimension: merged.dimension,
    difficulty: merged.difficultyId || merged.difficulty,
    place: merged.place,
    fear: merged.fear,
    task: merged.task,
    type: merged.type,
    size: merged.size,
    style: merged.style,
  });
  if (!input) {
    sendJson(res, 400, { ok: false, kind: 'badinput' });
    return;
  }

  // 改完照样要过校验：字数和规则质量不能因为手改就放水
  const checked = validateRecord(merged, input);
  if (!checked.ok) {
    sendJson(res, 400, {
      ok: false,
      kind: 'malformed',
      field: checked.field,
      message: describeFailure(checked),
    });
    return;
  }

  const next = {
    ...checked.record,
    // 编号与封面跟着原始记录走，编辑文字不该让它们变
    id: existing.id,
    image: existing.image,
    label: existing.label,
    source: existing.source,
    generatedAt: existing.generatedAt,
  };
  const saved = updateCaseForUser(caseKey, user.id, next);
  if (!saved) {
    sendJson(res, 404, { ok: false, kind: 'not-found' });
    return;
  }
  console.log(`[dread] 编辑副本 user=${user.username} key=${caseKey} fields=${Object.keys(patch).join(',')}`);
  sendJson(res, 200, { ok: true, record: { ...next, caseKey } });
}

/* ─────────────────────────── V2.5 局部模块 AI 重生成 & 独立审查 Agent ── */

const SECTION_FIELDS = {
  world: ['intro', 'mechanism', 'truth', 'reward', 'cost'],
  rules: ['rules'],
  entities: ['entities'],
  choices_endings: ['keyChoices', 'endings'],
  structure: ['locations', 'timeline', 'clues'],
};

async function handleCaseRegenerateSection(req, res, user, caseKey) {
  if (!sameOriginOk(req)) {
    sendJson(res, 403, { ok: false, kind: 'forbidden' });
    return;
  }
  const body = await readJsonBody(req, res);
  if (body === undefined) return;

  const section = String(body?.section || '').trim();
  const instruction = String(body?.instruction || '').trim().slice(0, 260);
  if (!REGENERATE_SECTIONS[section]) {
    sendJson(res, 400, { ok: false, kind: 'badinput', message: '不支持的局部重生成模块' });
    return;
  }
  const existing = findCaseForUser(caseKey, user.id);
  if (!existing) {
    sendJson(res, 404, { ok: false, kind: 'not-found', message: '请先将副本保存到「我的副本」后再使用局部重生成' });
    return;
  }
  if (!CFG.key || !CFG.endpoint) {
    sendJson(res, 503, { ok: false, kind: 'unconfigured', message: '服务端未接入模型，无法执行局部重生成' });
    return;
  }
  const ip = clientIp(req);
  if (!rateAllow(ip)) {
    sendJson(res, 429, { ok: false, kind: 'ratelimit', message: '请求太频繁，请稍后再试' });
    return;
  }

  const { system, user: userPrompt } = buildSectionRegeneratePrompt(existing, section, instruction);
  const up = await callUpstream(system, userPrompt);
  if (!up.ok) {
    sendJson(res, up.kind === 'quota' ? 429 : 502, { ok: false, kind: up.kind || 'upstream', message: '模型局部重生成失败，请稍后重试' });
    return;
  }
  const parsed = extractJson(up.text);
  if (!parsed || typeof parsed !== 'object') {
    sendJson(res, 502, { ok: false, kind: 'unparsable', message: '模型返回内容不是合法 JSON' });
    return;
  }

  const allowed = SECTION_FIELDS[section] || [];
  const patch = {};
  for (const field of allowed) {
    if (Object.prototype.hasOwnProperty.call(parsed, field)) patch[field] = parsed[field];
  }
  if (!Object.keys(patch).length) {
    sendJson(res, 502, { ok: false, kind: 'malformed', message: '模型未返回目标模块字段' });
    return;
  }

  let next;
  if (section === 'structure') {
    const locations = normalizeLocations(patch.locations);
    const timeline = normalizeTimeline(patch.timeline);
    const clues = normalizeClues(patch.clues);
    if (!locations.length && !timeline.length && !clues.length) {
      sendJson(res, 502, { ok: false, kind: 'malformed', message: '生成的 V2 结构为空' });
      return;
    }
    next = {
      ...existing,
      ...(locations.length ? { locations } : {}),
      ...(timeline.length ? { timeline } : {}),
      ...(clues.length ? { clues } : {}),
    };
  } else {
    const merged = { ...existing, ...patch };
    const input = pickInput({
      genre: merged.genre,
      dimension: merged.dimension,
      difficulty: merged.difficultyId || merged.difficulty,
      place: merged.place,
      fear: merged.fear,
      task: merged.task,
      type: merged.type,
      size: merged.size,
      style: merged.style,
    });
    if (!input) {
      sendJson(res, 400, { ok: false, kind: 'badinput' });
      return;
    }
    let checked = validateRecord(merged, input);
    if (!checked.ok) {
      const salvaged = salvageRecord(merged, input);
      if (salvaged) checked = validateRecord(salvaged.raw, input);
    }
    if (!checked.ok) {
      sendJson(res, 422, { ok: false, kind: 'malformed', field: checked.field, message: `重生成结果未通过校验：${describeFailure(checked)}` });
      return;
    }
    next = {
      ...checked.record,
      id: existing.id,
      image: existing.image,
      label: existing.label,
      source: existing.source,
      generatedAt: existing.generatedAt,
    };
  }

  updateCaseForUser(caseKey, user.id, next);
  const audit = auditCaseRecord(next, playEngine);
  console.log(`[dread] 局部重生成 user=${user.username} key=${caseKey} section=${section} score=${audit.score}`);
  sendJson(res, 200, { ok: true, section, record: { ...next, caseKey }, audit });
}

async function handleCaseAiReview(req, res, user, caseKey) {
  if (!sameOriginOk(req)) {
    sendJson(res, 403, { ok: false, kind: 'forbidden' });
    return;
  }
  const body = await readJsonBody(req, res);
  if (body === undefined) return;

  let record = null;
  if (caseKey === 'preview' && body?.record && typeof body.record === 'object') {
    record = body.record;
  } else {
    record = findCaseForUser(caseKey, user.id);
  }
  if (!record) {
    sendJson(res, 404, { ok: false, kind: 'not-found' });
    return;
  }

  const audit = auditCaseRecord(record, playEngine);
  if (!CFG.key || !CFG.endpoint) {
    sendJson(res, 200, {
      ok: true,
      mode: 'deterministic',
      audit,
      aiReview: null,
      message: '当前为演示模式，已返回确定性逻辑审查与 4 角色模拟通关报告。',
    });
    return;
  }

  const ip = clientIp(req);
  if (!rateAllow(ip)) {
    sendJson(res, 429, { ok: false, kind: 'ratelimit', message: '审查请求太频繁，请稍后再试' });
    return;
  }

  const { system, user: userPrompt } = buildAiReviewPrompt(record, audit);
  const up = await callUpstream(system, userPrompt);
  if (!up.ok) {
    sendJson(res, 200, {
      ok: true,
      mode: 'deterministic',
      audit,
      aiReview: null,
      message: 'AI 审查模型暂时繁忙，已回退展示本地确定性审查报告。',
    });
    return;
  }

  const parsed = extractJson(up.text);
  if (!parsed || typeof parsed !== 'object') {
    sendJson(res, 200, {
      ok: true,
      mode: 'deterministic',
      audit,
      aiReview: null,
      message: 'AI 审查输出格式异常，已展示本地确定性审查报告。',
    });
    return;
  }

  const aiReview = {
    overallScore: Math.max(0, Math.min(100, Math.round(Number(parsed.overallScore) || audit.score))),
    verdict: String(parsed.verdict || '').trim().slice(0, 140),
    dimensions: Array.isArray(parsed.dimensions)
      ? parsed.dimensions.slice(0, 6).map((d) => ({
          name: String(d?.name || '维度').trim().slice(0, 20),
          score: Math.max(0, Math.min(100, Math.round(Number(d?.score) || 70))),
          comment: String(d?.comment || '').trim().slice(0, 120),
        }))
      : [],
    strengths: Array.isArray(parsed.strengths) ? parsed.strengths.map((s) => String(s || '').trim().slice(0, 120)).filter(Boolean).slice(0, 4) : [],
    weaknesses: Array.isArray(parsed.weaknesses) ? parsed.weaknesses.map((s) => String(s || '').trim().slice(0, 120)).filter(Boolean).slice(0, 5) : [],
    rewriteSuggestions: Array.isArray(parsed.rewriteSuggestions)
      ? parsed.rewriteSuggestions.map((s) => String(s || '').trim().slice(0, 140)).filter(Boolean).slice(0, 4)
      : [],
  };

  console.log(`[dread] AI 审查完成 user=${user.username} key=${caseKey} score=${aiReview.overallScore}`);
  sendJson(res, 200, { ok: true, mode: 'ai', audit, aiReview });
}

/* ─────────────────────────── V3.0 动态世界记忆 & NPC 交涉演绎 ───────── */

function deterministicNpcFallback(npcState, playerMessage) {
  const msg = String(playerMessage || '');
  const friendly = /善意|合作|交易|帮忙|请教|遵守|规矩|线索/.test(msg);
  const hostile = /威胁|强闯|逼问|破坏|无视|攻击/.test(msg);
  const delta = hostile ? -8 : friendly ? 6 : 2;
  const attitude = npcState?.attitude || '中立';
  const name = npcState?.name || '守望者';
  const mem = npcState?.memories?.length ? `（它似乎还记得：${npcState.memories[npcState.memories.length - 1]}）` : '';
  const reply = hostile
    ? `${name}的目光骤然冷了下来，脚步向你逼近半寸，空气里多了一丝压迫感。${mem}`
    : friendly
      ? `${name}微微颔首，沉默片刻后压低声音提醒你留意脚下与时间的变化。${mem}`
      : `${name}没有正面回答，只是顺着你的话停顿了半拍，像是在掂量你的分量。${mem}`;
  const clueHint = friendly && (attitude === '友善' || attitude === '信任') && npcState?.tell
    ? `隐约看出端倪：${npcState.tell}`
    : '';
  return {
    reply,
    attitudeDelta: delta,
    memorySnippet: `玩家交涉：「${msg.slice(0, 18) || '试探'}」`,
    clueHint,
  };
}

async function handleNpcInteract(req, res, user) {
  if (!sameOriginOk(req)) {
    sendJson(res, 403, { ok: false, kind: 'forbidden' });
    return;
  }
  const body = await readJsonBody(req, res);
  if (body === undefined) return;

  const record = body?.record && typeof body.record === 'object' ? body.record : null;
  const npcState = body?.npcState && typeof body.npcState === 'object' ? body.npcState : null;
  const worldClock = body?.worldClock && typeof body.worldClock === 'object' ? body.worldClock : {};
  const faction = body?.faction && typeof body.faction === 'object' ? body.faction : {};
  const message = String(body?.message || '').trim().slice(0, 200);
  if (!record || !npcState || !message) {
    sendJson(res, 400, { ok: false, kind: 'badinput', message: '缺少交涉对象或对话内容' });
    return;
  }

  if (!CFG.key || !CFG.endpoint) {
    sendJson(res, 200, { ok: true, mode: 'deterministic', ...deterministicNpcFallback(npcState, message) });
    return;
  }

  const ip = clientIp(req);
  if (!rateAllow(ip)) {
    sendJson(res, 429, { ok: false, kind: 'ratelimit', message: '交涉太频繁，请稍后再试' });
    return;
  }

  const { system, user: userPrompt } = buildNpcInteractPrompt(record, npcState, worldClock, faction, message);
  const up = await callUpstream(system, userPrompt);
  if (!up.ok) {
    sendJson(res, 200, { ok: true, mode: 'deterministic', ...deterministicNpcFallback(npcState, message) });
    return;
  }
  const parsed = extractJson(up.text);
  if (!parsed || typeof parsed !== 'object' || !String(parsed.reply || '').trim()) {
    sendJson(res, 200, { ok: true, mode: 'deterministic', ...deterministicNpcFallback(npcState, message) });
    return;
  }

  const attitudeDelta = Math.max(-15, Math.min(15, Math.round(Number(parsed.attitudeDelta) || 0)));
  console.log(`[dread] V3 NPC交涉 user=${user.username} npc=${npcState.name} delta=${attitudeDelta}`);
  sendJson(res, 200, {
    ok: true,
    mode: 'ai',
    reply: String(parsed.reply).trim().slice(0, 220),
    attitudeDelta,
    memorySnippet: String(parsed.memorySnippet || `交涉：${message.slice(0, 18)}`).trim().slice(0, 80),
    clueHint: String(parsed.clueHint || '').trim().slice(0, 120),
  });
}

/* ─────────────────────────────────────────── 分享 ───────────────────── */

/** 公开读的限流，单独一个桶，别和生成额度混在一起 */
const shareRate = new Map();
const SHARE_RATE_PER_HOUR = 120;

/**
 * 恢复码接口单独限流。
 *
 * 恢复码有 30^16 的熵，理论上猜不动；但这是唯一免登录改密码的入口，
 * 不限流就等于把账号爆破的尝试次数交给攻击者决定。
 * 生成和验证共用一个桶：正常用户不会一分钟点十次。
 */
const recoveryRate = new Map();
const RECOVERY_RATE_PER_HOUR = 20;
function recoveryRateAllow(ip) {
  const now = Date.now();
  let hits = recoveryRate.get(ip) || [];
  hits = hits.filter((t) => now - t < 3600 * 1000);
  if (hits.length >= RECOVERY_RATE_PER_HOUR) {
    recoveryRate.set(ip, hits);
    return false;
  }
  hits.push(now);
  recoveryRate.set(ip, hits);
  return true;
}

function shareRateAllow(ip) {
  const now = Date.now();
  let hits = shareRate.get(ip) || [];
  hits = hits.filter((t) => now - t < 3600 * 1000);
  if (hits.length >= SHARE_RATE_PER_HOUR) {
    shareRate.set(ip, hits);
    return false;
  }
  hits.push(now);
  shareRate.set(ip, hits);
  return true;
}

/** 分享必须是登录用户：游客 7 天后会被清理，链接会莫名其妙失效 */
async function handleShareCreate(req, res, user, caseKey) {
  if (!sameOriginOk(req)) {
    sendJson(res, 403, { ok: false, kind: 'forbidden' });
    return;
  }
  if (String(user.username || '').startsWith('guest_')) {
    sendJson(res, 200, { ok: false, kind: 'need-login', message: '分享需要登录账号（游客档案 7 天后会被清理）' });
    return;
  }
  const owned = findCaseForUser(caseKey, user.id);
  if (!owned) {
    sendJson(res, 404, { ok: false, kind: 'not-found' });
    return;
  }

  /**
   * 有效期：请求里给 days（0 = 永久），没给就按 30 天。
   * 默认不给永久，是因为分享链接一旦泄露，作者多半不会记得回来撤销。
   */
  let days = 30;
  // 只在实际带了请求体时才解析：POST 不带 body 时 Content-Length 是 "0"，
  // 直接解析会得到"不是合法 JSON"，把合法的无参分享挡掉
  if (Number(req.headers['content-length'] || 0) > 0) {
    const body = await readJsonBody(req, res);
    if (body === undefined) return;
    if (body?.days !== undefined) days = Math.max(0, Math.min(365, Math.trunc(Number(body.days)) || 0));
  }

  const existing = findActiveShare(caseKey);
  let share = existing;
  if (!share) {
    share = createShare({ token: base64url(randomBytes(32)), caseKey, userId: user.id, days });
    console.log(`[dread] 创建分享 user=${user.username} key=${caseKey} token=${share.token.slice(0, 8)}…`);
  }
  sendJson(res, 200, {
    ok: true,
    token: share.token,
    path: `/s/${share.token}`,
    views: share.views,
    // 已有分享时沿用旧的，expiresAt 可能和这次请求的 days 不一致，前端要如实显示
    expiresAt: share.expiresAt || null,
    reused: Boolean(existing),
  });
}

function handleShareRevoke(req, res, user, caseKey) {
  if (!sameOriginOk(req)) {
    sendJson(res, 403, { ok: false, kind: 'forbidden' });
    return;
  }
  const owned = findCaseForUser(caseKey, user.id);
  if (!owned) {
    sendJson(res, 404, { ok: false, kind: 'not-found' });
    return;
  }
  const done = revokeShares(caseKey, user.id);
  sendJson(res, 200, { ok: true, revoked: done });
}

/** GET /api/shared/:token —— 公开读取，不需要任何 cookie */
function handleSharedView(req, res, token) {
  const ip = clientIp(req);
  if (!shareRateAllow(ip)) {
    sendJson(res, 429, { ok: false, kind: 'ratelimit', message: '访问太频繁，稍后再试' });
    return;
  }
  const payload = findSharePayload(token);
  if (!payload) {
    sendJson(res, 404, { ok: false, kind: 'not-found', message: '链接不存在或已撤销' });
    return;
  }
  incrementShareViews(token);

  // 只暴露分享需要的东西：正文 + 有哪些配图，不给 caseKey / userId
  const images = listImages(payload.caseKey).filter((i) => i.status === 'ready');
  sendJson(res, 200, {
    ok: true,
    record: payload.record,
    ownerName: payload.ownerName,
    sharedAt: payload.sharedAt,
    views: payload.views + 1,
    art: images.map((i) => ({ target: i.target, kind: i.kind, url: `/api/shared/${token}/art/${i.target}` })),
    // 这份副本被玩过多少次：分享页上给点"有人玩过"的证明
    popularity: casePopularity(payload.caseKey),
    playable: true,
  });
}

/** 公开取图：token 就是凭证 */
async function handleSharedArt(req, res, token, target) {
  const ip = clientIp(req);
  if (!shareRateAllow(ip)) {
    sendJson(res, 429, { ok: false, kind: 'ratelimit' });
    return;
  }
  const payload = findSharePayload(token);
  if (!payload) {
    sendJson(res, 404, { ok: false, kind: 'not-found' });
    return;
  }
  const image = findImage(payload.caseKey, target);
  if (!image || image.status !== 'ready' || !image.file) {
    sendJson(res, 404, { ok: false, kind: 'not-found' });
    return;
  }
  const filePath = normalize(join(IMAGE_DIR, image.file));
  if (!filePath.startsWith(IMAGE_DIR + sep) || !existsSync(filePath)) {
    sendJson(res, 404, { ok: false, kind: 'not-found' });
    return;
  }
  const buf = await readFile(filePath);
  res.writeHead(200, {
    'Content-Type': image.mime || 'image/webp',
    'Content-Length': buf.length,
    // 链接本身就是凭证，可以让中间层缓存一天，减少回源
    'Cache-Control': 'public, max-age=86400',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(buf);
}

/* ─────────────────────────────────────────── 运行统计 ───────────────── */

/**
 * 进程内轻量计数器。
 *
 * 为什么不做成落库：这是"最近变没变慢"的观测数据，重启清零可以接受，
 * 而且每 5 分钟写一次库反而会把简单的事搞复杂。真要看历史就翻
 * journalctl 的结构化日志。
 *
 * 环形窗口：只留最近 N 条耗时，避免长期运行内存无限涨。
 */
const METRICS = {
  startedAt: Date.now(),
  generate: { ok: 0, fail: 0, salvaged: 0, retried: 0, durations: [] },
  image: { ok: 0, fail: 0, durations: [] },
  // 失败原因分类，方便一眼看出是模型通道还是校验问题
  failKinds: {},
};
const DURATION_WINDOW = 200;

function noteDuration(list, ms) {
  list.push(ms);
  if (list.length > DURATION_WINDOW) list.shift();
}

function pct(list, p) {
  if (!list.length) return null;
  const sorted = [...list].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
}

function metricsSnapshot() {
  const avg = (list) => (list.length ? Math.round(list.reduce((a, b) => a + b, 0) / list.length) : null);
  const gen = METRICS.generate;
  const genTotal = gen.ok + gen.fail;
  const img = METRICS.image;
  const imgTotal = img.ok + img.fail;

  return {
    uptimeSeconds: Math.round((Date.now() - METRICS.startedAt) / 1000),
    generate: {
      total: genTotal,
      ok: gen.ok,
      fail: gen.fail,
      successRate: genTotal ? Math.round((gen.ok / genTotal) * 100) : null,
      // 平均与 p95 都只统计成功的，失败没有"耗时"意义
      avgMs: avg(gen.durations),
      p95Ms: pct(gen.durations, 95),
      salvaged: gen.salvaged,
      retried: gen.retried,
    },
    image: {
      total: imgTotal,
      ok: img.ok,
      fail: img.fail,
      successRate: imgTotal ? Math.round((img.ok / imgTotal) * 100) : null,
      avgMs: avg(img.durations),
      p95Ms: pct(img.durations, 95),
    },
    failKinds: { ...METRICS.failKinds },
  };
}

/** 一个需要鉴权的运维接口：只给看数字，不给看用户数据 */
function handleStats(req, res) {
  const token = String(process.env.STATS_TOKEN || '').trim();
  // 没配 token 就只在回环地址上开放，避免公网裸奔
  if (token) {
    const provided = req.headers['x-stats-token'] || '';
    if (provided !== token) {
      sendJson(res, 403, { ok: false, kind: 'forbidden' });
      return;
    }
  } else if (!isLoopback(req)) {
    sendJson(res, 404, { ok: false, kind: 'not-found' });
    return;
  }
  sendJson(res, 200, { ok: true, ...metricsSnapshot() });
}

/* ─────────────────────────────────────────── 静态文件 ───────────────── */

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  // .mjs 必须显式声明：否则会以 application/octet-stream + nosniff 返回，
  // 浏览器直接拒绝执行，动态 import 报错（试玩引擎就踩了这个）
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

async function serveStatic(req, res, pathname) {
  let rel;
  try {
    rel = decodeURIComponent(pathname);
  } catch {
    sendJson(res, 400, { ok: false, kind: 'badpath' });
    return;
  }
  if (rel === '/' || rel === '') rel = '/index.html';
  if (rel.includes('\0') || rel.split('/').some((seg) => seg === '..')) {
    sendJson(res, 400, { ok: false, kind: 'badpath' });
    return;
  }

  const filePath = normalize(join(PUBLIC_DIR, rel));
  // 必须真的在 PUBLIC_DIR 之内，防越界读文件
  if (filePath !== PUBLIC_DIR && !filePath.startsWith(PUBLIC_DIR + sep)) {
    sendJson(res, 403, { ok: false, kind: 'forbidden' });
    return;
  }

  if (!existsSync(filePath)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404');
    return;
  }

  const ext = filePath.slice(filePath.lastIndexOf('.')).toLowerCase();
  const buf = await readFile(filePath);
  const isHtml = ext === '.html';
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Content-Length': buf.length,
    // 站点没有哈希文件名：HTML 一律不缓存，改一次立刻可见；
    // 图片给一段时间缓存，省流量
    'Cache-Control': isHtml ? 'no-store' : ext === '.webp' || ext === '.png' ? 'public, max-age=86400' : 'no-cache',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'same-origin',
    'X-Frame-Options': 'DENY',
    'Content-Security-Policy':
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  });
  res.end(buf);
}

/* ─────────────────────────────────────────── 路由 ───────────────────── */

const server = http.createServer(async (req, res) => {
  /**
   * 兜住同步抛出：路由里万一有 bug（比如漏了 import、调用 undefined），
   * 不能让请求挂在那儿等超时。至少回一个 500，客户端能立刻看到失败。
   */
  try {
    await route(req, res);
  } catch (err) {
    fail(res, err);
  }
});

async function route(req, res) {
  const url = new URL(req.url || '/', 'http://localhost');
  const pathname = url.pathname;
  const query = url.searchParams;

  /* ── 生成（游客也能用，有每日额度与限流兜底）── */
  if (pathname === '/api/generate/stream') {
    handleGenerateStream(req, res).catch((err) => {
      console.error(`[dread] 流式异常: ${String(err?.message || err)}`);
      if (!res.headersSent) sendJson(res, 200, { ok: false, kind: 'server' });
    });
    return;
  }
  if (pathname === '/api/generate') {
    handleGenerate(req, res).catch((err) => {
      console.error(`[dread] 未捕获异常: ${String(err?.message || err)}`);
      if (!res.headersSent) sendJson(res, 200, { ok: false, kind: 'server', message: '服务端异常' });
    });
    return;
  }
  if (pathname === '/api/meta') {
    handleMeta(req, res);
    return;
  }
  if (pathname === '/api/health') {
    handleHealth(req, res);
    return;
  }
  if (pathname === '/api/stats') {
    handleStats(req, res);
    return;
  }

  /* ── 账号 ── */
  if (pathname === '/api/auth/config') {
    handleAuthConfig(req, res);
    return;
  }
  if (pathname === '/api/auth/me') {
    handleMe(req, res);
    return;
  }
  /* ── 导入导出文件：把"可带走"补成"能带回来" ── */
  if (pathname === '/api/account/import' && req.method === 'POST') {
    const actor = requireActor(req, res);
    if (!actor) return;
    if (actor.isGuest) {
      sendJson(res, 403, { ok: false, kind: 'guest', message: '先登录再导入。' });
      return;
    }
    if (!sameOriginOk(req)) {
      sendJson(res, 403, { ok: false, kind: 'forbidden' });
      return;
    }
    // 导出文件可能上百 KB，默认 16KB 的body上限不够
    const body = await readJsonBody(req, res, { maxBytes: 4 * 1024 * 1024 });
    if (body === undefined) return;
    if (body?.format && body.format !== 'dread-archive/v1') {
      sendJson(res, 400, { ok: false, kind: 'badformat', message: '不认识的文件格式。' });
      return;
    }
    const result = importUserData(actor.user.id, body);
    console.log(
      `[dread] 导入 user=${actor.user.username} cases=${result.casesImported} plays=${result.playsImported} skipped=${result.skipped}`
    );
    sendJson(res, 200, { ok: true, ...result });
    return;
  }
  /* ── 导出我的全部数据 ── */
  if (pathname === '/api/account/export' && req.method === 'GET') {
    const actor = requireActor(req, res);
    if (!actor) return;
    const data = exportUserData(actor.user.id);
    if (!data) {
      sendJson(res, 404, { ok: false, kind: 'not-found' });
      return;
    }
    const filename = `dread-archive-${data.user.username}-${new Date().toISOString().slice(0, 10)}.json`;
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename.replace(/[^\w.-]/g, '_')}"`,
      'Cache-Control': 'no-store',
    });
    res.end(JSON.stringify(data, null, 2));
    return;
  }

  /* ── 注销账号：要输用户名 + 当前密码，删完不可恢复 ── */
  if (pathname === '/api/account' && req.method === 'DELETE') {
    const actor = requireActor(req, res);
    if (!actor) return;
    if (actor.isGuest) {
      sendJson(res, 403, { ok: false, kind: 'guest', message: '游客身份没有可注销的账号。' });
      return;
    }
    if (!sameOriginOk(req)) {
      sendJson(res, 403, { ok: false, kind: 'forbidden' });
      return;
    }
    const body = await readJsonBody(req, res);
    if (body === undefined) return;
    if (String(body?.confirm || '') !== actor.user.username) {
      sendJson(res, 400, { ok: false, kind: 'confirm-mismatch', message: '请输入完整的用户名以确认。' });
      return;
    }
    /**
     * 有本地密码的账号必须验密码。
     *
     * 不能用 actor.user.hasPassword —— toActor() 只暴露公开字段，没有这个属性，
     * 判断会恒为 false，密码校验被静默跳过（实测：随便填个密码就能删号）。
     * 这里直接读库里的 password_hash。
     */
    const fullUser = findUserById(actor.user.id);
    if (fullUser?.password_hash) {
      if (!body?.password || !verifyPassword(String(body.password), fullUser.password_hash)) {
        sendJson(res, 400, { ok: false, kind: 'bad-password', message: '当前密码不正确。' });
        return;
      }
    }
    const removed = deleteUserAccount(actor.user.id);
    if (!removed) {
      sendJson(res, 404, { ok: false, kind: 'not-found' });
      return;
    }
    // 图片文件不在事务里，单独清；删失败不影响账号已经删掉这件事
    let removedFiles = 0;
    for (const rel of removed.files) {
      try {
        const abs = normalize(join(IMAGE_DIR, rel));
        if (abs.startsWith(IMAGE_DIR + sep) && existsSync(abs)) {
          unlinkSync(abs);
          removedFiles += 1;
        }
      } catch {
        /* 单个文件删不掉不算失败 */
      }
    }
    console.log(`[dread] 注销账号 user=${removed.username} files=${removedFiles}`);
    destroySession(req);
    sendJsonWith(res, 200, { ok: true, removedFiles }, { 'Set-Cookie': clearCookie() });
    return;
  }
  /* ── 账号总览：这个人在这站留下了什么 ── */
  if (pathname === '/api/account/summary' && req.method === 'GET') {
    const actor = requireActor(req, res);
    if (!actor) return;
    sendJson(res, 200, { ok: true, overview: accountOverview(actor.user.id) });
    return;
  }
  if (pathname === '/api/auth/register' && req.method === 'POST') {
    handleRegister(req, res).catch((err) => fail(res, err));
    return;
  }
  if (pathname === '/api/auth/login' && req.method === 'POST') {
    handleLogin(req, res).catch((err) => fail(res, err));
    return;
  }
  if (pathname === '/api/auth/logout' && req.method === 'POST') {
    handleLogout(req, res);
    return;
  }
  if (pathname === '/api/auth/password' && req.method === 'POST') {
    handlePasswordChange(req, res).catch((err) => fail(res, err));
    return;
  }
  if (pathname === '/api/auth/recover' && req.method === 'POST') {
    handleRecover(req, res).catch((err) => fail(res, err));
    return;
  }
  if (pathname === '/api/account/recovery' && req.method === 'POST') {
    handleRecoveryIssue(req, res).catch((err) => fail(res, err));
    return;
  }

  /* ── linux.do OAuth ── */
  if (pathname === '/auth/linuxdo') {
    handleLinuxdoStart(req, res);
    return;
  }
  if (pathname === '/auth/linuxdo/callback') {
    handleLinuxdoCallback(req, res, query).catch((err) => fail(res, err, true));
    return;
  }

  /* ── 副本与配图：登录用户或该浏览器的游客身份，都按 user_id 隔离 ── */
  if (pathname === '/api/cases') {
    const actor = requireActor(req, res);
    if (!actor) return;
    if (req.method === 'GET') {
      handleCasesList(req, res, actor.user, actor.isGuest);
      return;
    }
    if (req.method === 'POST') {
      handleCasesCreate(req, res, actor.user, actor.isGuest).catch((err) => fail(res, err));
      return;
    }
    sendJson(res, 405, { ok: false, kind: 'badinput' });
    return;
  }
  if (pathname.startsWith('/api/cases/') && pathname.endsWith('/images') && req.method === 'GET') {
    const actor = requireActor(req, res);
    if (!actor) return;
    const caseKey = decodeURIComponent(pathname.slice('/api/cases/'.length, -'/images'.length));
    // 归属校验：不是自己的副本一律 404，连"存在与否"都不透露
    const owned = findCaseForUser(caseKey, actor.user.id);
    if (!owned) {
      sendJson(res, 404, { ok: false, kind: 'not-found' });
      return;
    }
    sendJson(res, 200, { ok: true, images: listImages(caseKey) });
    return;
  }
  if (pathname.startsWith('/api/cases/') && pathname.endsWith('/illustrate') && req.method === 'POST') {
    const actor = requireActor(req, res);
    if (!actor) return;
    const caseKey = decodeURIComponent(pathname.slice('/api/cases/'.length, -'/illustrate'.length));
    handleIllustrateBatch(req, res, actor.user, caseKey).catch((err) => fail(res, err));
    return;
  }
  if (pathname.startsWith('/api/cases/') && pathname.endsWith('/regenerate-section') && req.method === 'POST') {
    const actor = requireActor(req, res);
    if (!actor) return;
    const caseKey = decodeURIComponent(pathname.slice('/api/cases/'.length, -'/regenerate-section'.length));
    handleCaseRegenerateSection(req, res, actor.user, caseKey).catch((err) => fail(res, err));
    return;
  }
  if (pathname.startsWith('/api/cases/') && pathname.endsWith('/ai-review') && req.method === 'POST') {
    const actor = requireActor(req, res);
    if (!actor) return;
    const caseKey = decodeURIComponent(pathname.slice('/api/cases/'.length, -'/ai-review'.length));
    handleCaseAiReview(req, res, actor.user, caseKey).catch((err) => fail(res, err));
    return;
  }
  /* ── 分享（创建/撤销要登录；读取公开）──
     必须排在「删除副本」之前：DELETE /api/cases/<key>/share 也是
     /api/cases/ 开头，路由顺序反了会被删副本那条抢先吃掉（实测踩到）。 */
  if (pathname.startsWith('/api/cases/') && pathname.endsWith('/share')) {
    const actor = requireActor(req, res);
    if (!actor) return;
    const caseKey = decodeURIComponent(pathname.slice('/api/cases/'.length, -'/share'.length));
    if (req.method === 'POST') {
      handleShareCreate(req, res, actor.user, caseKey).catch((err) => fail(res, err));
      return;
    }
    if (req.method === 'DELETE') {
      handleShareRevoke(req, res, actor.user, caseKey);
      return;
    }
    sendJson(res, 405, { ok: false, kind: 'badinput' });
    return;
  }
  // 只匹配 /api/cases/<key> 这一层，避免吃掉更深的子路径
  if (pathname.startsWith('/api/cases/') && req.method === 'PATCH' && pathname.split('/').filter(Boolean).length === 3) {
    const actor = requireActor(req, res);
    if (!actor) return;
    handleCaseUpdate(req, res, actor.user, decodeURIComponent(pathname.slice('/api/cases/'.length))).catch((err) => fail(res, err));
    return;
  }
  if (pathname.startsWith('/api/cases/') && req.method === 'DELETE' && pathname.split('/').filter(Boolean).length === 3) {
    const actor = requireActor(req, res);
    if (!actor) return;
    handleCaseDelete(req, res, actor.user, decodeURIComponent(pathname.slice('/api/cases/'.length)));
    return;
  }
  if (pathname === '/api/illustrate' && req.method === 'POST') {
    const actor = requireActor(req, res);
    if (!actor) return;
    handleIllustrate(req, res, actor.user, actor.isGuest).catch((err) => fail(res, err));
    return;
  }

  /* ── V3.0 跨周目动态世界记忆 & NPC 实时交涉 ── */
  if (pathname === '/api/world-state') {
    const actor = requireActor(req, res);
    if (!actor) return;
    if (req.method === 'GET') {
      const scope = String(url.searchParams.get('scope') || '').trim().slice(0, 80);
      if (!scope) {
        sendJson(res, 400, { ok: false, kind: 'badinput' });
        return;
      }
      sendJson(res, 200, { ok: true, state: getWorldState(actor.user.id, scope) });
      return;
    }
    if (!sameOriginOk(req)) {
      sendJson(res, 403, { ok: false, kind: 'forbidden' });
      return;
    }
    if (req.method === 'PUT') {
      const body = await readJsonBody(req, res);
      if (body === undefined) return;
      const scope = String(body?.scope || '').trim().slice(0, 80);
      if (!scope || !body?.state || typeof body.state !== 'object') {
        sendJson(res, 400, { ok: false, kind: 'badinput' });
        return;
      }
      saveWorldState(actor.user.id, scope, body.state);
      sendJson(res, 200, { ok: true });
      return;
    }
    if (req.method === 'DELETE') {
      const scope = String(url.searchParams.get('scope') || '').trim().slice(0, 80);
      if (!scope) {
        sendJson(res, 400, { ok: false, kind: 'badinput' });
        return;
      }
      resetWorldState(actor.user.id, scope);
      sendJson(res, 200, { ok: true });
      return;
    }
    sendJson(res, 405, { ok: false, kind: 'badinput' });
    return;
  }
  if (pathname === '/api/play/npc-interact' && req.method === 'POST') {
    const actor = requireActor(req, res);
    if (!actor) return;
    handleNpcInteract(req, res, actor.user).catch((err) => fail(res, err));
    return;
  }

  /* ── 系列：一条副本的整条续作链 ── */
  const seriesMatch = pathname.match(/^\/api\/cases\/([A-Za-z0-9-]+)\/series$/);
  if (seriesMatch && req.method === 'GET') {
    const actor = requireActor(req, res);
    if (!actor) return;
    // full=1 时把每部的完整记录也带回来，供「导出全套」用
    const chain = seriesOf(actor.user.id, seriesMatch[1], { withRecords: query.get('full') === '1' });
    sendJson(res, 200, { ok: true, series: chain });
    return;
  }
  /* ── 系列改名：传链上任意一部都行，名字写在根上 ── */
  if (seriesMatch && (req.method === 'PATCH' || req.method === 'POST')) {
    const actor = requireActor(req, res);
    if (!actor) return;
    if (!sameOriginOk(req)) {
      sendJson(res, 403, { ok: false, kind: 'forbidden' });
      return;
    }
    const body = await readJsonBody(req, res);
    if (body === undefined) return;
    const renamed = renameSeries(actor.user.id, seriesMatch[1], body?.name);
    if (!renamed) {
      sendJson(res, 404, { ok: false, kind: 'not-found' });
      return;
    }
    sendJson(res, 200, { ok: true, ...renamed });
    return;
  }
  /* ── 对局记录（游客也记，方便看自己战绩）── */
  if (pathname === '/api/plays/summary') {
    const actor = requireActor(req, res);
    if (!actor) return;
    sendJson(res, 200, {
      ok: true,
      cases: playSummary(actor.user.id),
      daily: dailySummary(actor.user.id),
      series: seriesOverview(actor.user.id),
    });
    return;
  }
  if (pathname === '/api/plays') {
    const actor = requireActor(req, res);
    if (!actor) return;
    if (req.method === 'POST') {
      handlePlayCreate(req, res, actor.user).catch((err) => fail(res, err));
      return;
    }
    if (req.method === 'GET') {
      handlePlayList(req, res, actor.user, query.get('caseKey') || null, query.get('shareToken') || null, query.get('day') || null);
      return;
    }
    sendJson(res, 405, { ok: false, kind: 'badinput' });
    return;
  }
  if (pathname.startsWith('/api/shared/')) {
    const rest = pathname.slice('/api/shared/'.length).split('/');
    const token = decodeURIComponent(rest[0] || '');
    if (!token) {
      sendJson(res, 404, { ok: false, kind: 'not-found' });
      return;
    }
    // /api/shared/<token>/art/<target>
    if (rest.length === 3 && rest[1] === 'art') {
      handleSharedArt(req, res, token, decodeURIComponent(rest[2] || '')).catch((err) => fail(res, err));
      return;
    }
    if (rest.length === 1) {
      handleSharedView(req, res, token);
      return;
    }
    sendJson(res, 404, { ok: false, kind: 'not-found' });
    return;
  }
  if (pathname.startsWith('/s/')) {
    // 短链：爬虫不跑 JS，所以这里直接把带 og 标签的 HTML 吐出来；
    // 人访问时前端会接管渲染成完整只读页。
    const token = pathname.slice('/s/'.length).replace(/[^A-Za-z0-9_-]/g, '');
    if (!token) {
      redirect(res, '/');
      return;
    }
    const shared = findSharePayload(token);
    if (!shared) {
      redirect(res, '/?share=' + token);
      return;
    }
    const indexPath = join(PUBLIC_DIR, 'index.html');
    let html = '';
    try {
      html = await readFile(indexPath, 'utf8');
    } catch {
      redirect(res, `/?share=${token}`);
      return;
    }
    const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    const title = `${shared.record.title || '副本'} · 歧路档案`;
    const intro = String(shared.record.intro || '').slice(0, 110);
    const scene = findImage(shared.caseKey, 'scene');
    const imageUrl = scene && scene.status === 'ready' ? `${PUBLIC_ORIGIN}/api/shared/${token}/art/scene` : `${PUBLIC_ORIGIN}/assets/covers/clocktower.webp`;
    html = html
      .replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`)
      .replace(/<meta name="description" content="[^"]*"/, `<meta name="description" content="${esc(intro)}"`)
      .replace(/<meta property="og:title" content="[^"]*"/, `<meta property="og:title" content="${esc(title)}"`)
      .replace(/<meta property="og:description" content="[^"]*"/, `<meta property="og:description" content="${esc(intro)}"`)
      .replace(/<meta property="og:image" content="[^"]*"/, `<meta property="og:image" content="${esc(imageUrl)}"`)
      // 前端启动时仍然按 ?share= 走只读视图
      .replace('<head>', `<head>\n    <script>history.replaceState(null,'','/?share=${token}');</script>`);

    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(html);
    return;
  }
  if (pathname.startsWith('/media/')) {
    serveMedia(req, res, pathname).catch((err) => fail(res, err));
    return;
  }

  serveStatic(req, res, pathname).catch((err) => {
    console.error(`[dread] 静态文件异常: ${String(err?.message || err)}`);
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('500');
    }
  });
}

/** 统一的兜底错误处理：不把堆栈和内部信息回给浏览器 */
function fail(res, err, isRedirect = false) {
  console.error(`[dread] 请求异常: ${String(err?.message || err).slice(0, 200)}`);
  if (res.headersSent) return;
  if (isRedirect) {
    redirect(res, '/?login=failed');
    return;
  }
  sendJson(res, 500, { ok: false, kind: 'server', message: '服务端异常' });
}

process.on('unhandledRejection', (err) => {
  console.error(`[dread] unhandledRejection: ${String(err?.message || err)}`);
});

/**
 * 同步路由里抛的异常必须当场回 500。
 *
 * 这条是补坑：series 路由漏了 import，调用 undefined 直接抛 TypeError。
 * 请求处理器是 async 的，抛出去只会进 unhandledRejection 日志，
 * 但 res 从没结束——客户端要一直等到 5 分钟超时。用户看到的是"卡住了"，
 * 日志里却只有一行无关紧要的告警。
 */
process.on('uncaughtException', (err) => {
  console.error(`[dread] uncaughtException: ${String(err?.stack || err).slice(0, 400)}`);
});

server.listen(CFG.port, process.env.HOST || '127.0.0.1', () => {
  // 游客是自动建的，会攒；启动时清一次七天前的，之后每 6 小时一次
  const purgeGuests = () => {
    try {
      const cutoff = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
      const { rows: removed, files } = purgeGuestAccounts(cutoff);
      if (removed.length) console.log(`[dread] 清理游客账号 ${removed.length} 个`);
      // 游客的图也要跟着删，否则磁盘上会一直堆着没人引用的文件
      let goneFiles = 0;
      for (const rel of files) {
        try {
          const abs = normalize(join(IMAGE_DIR, rel));
          if (abs.startsWith(IMAGE_DIR + sep) && existsSync(abs)) {
            unlinkSync(abs);
            goneFiles += 1;
          }
        } catch {
          /* 单个删不掉不算失败 */
        }
      }
      if (goneFiles) console.log(`[dread] 清理游客配图 ${goneFiles} 张`);
      // 用量按天累计，留 30 天便于排查，再老的就清掉
      const usageCutoff = new Date(Date.now() - USAGE_KEEP_DAYS * 24 * 3600 * 1000).toISOString().slice(0, 10);
      const purgedUsage = purgeUsageBefore(usageCutoff);
      if (purgedUsage) console.log(`[dread] 清理用量记录 ${purgedUsage} 行`);
    } catch (err) {
      console.error(`[dread] 清理游客失败: ${String(err?.message || err).slice(0, 120)}`);
    }
  };
  purgeGuests();
  setInterval(purgeGuests, 6 * 3600 * 1000).unref();
  resumePendingImages();
  setInterval(sweepStalePendingImages, 2 * 60 * 1000).unref();
  console.log(
    `[dread] 监听 ${process.env.HOST || '127.0.0.1'}:${CFG.port} | public=${PUBLIC_DIR} | ` +
      `model=${CFG.model} configured=${Boolean(CFG.key && CFG.endpoint)} ` +
      `maxTokens=${CFG.maxTokens > 0 ? CFG.maxTokens : 'upstream-default'} ` +
      `retries=${CFG.retries} dailyCap=${CFG.dailyCap} | ` +
      `image=${IMAGE.enabled ? `${IMAGE.model}(timeout=${IMAGE.timeoutMs}ms,max=${IMAGE.maxImages})` : 'off'} | ` +
      `day=${beijingDayKey()} used=${dailyUsed()}`
  );
  if (!CFG.key || !CFG.endpoint) {
    console.warn('[dread] 未配置 LLM_KEY / LLM_BASE_URL —— 前端会显示「演示模式」，生成按钮回退到预设样例。');
  }
});

// 导出句柄：集成测试要能优雅关闭，否则 Windows 上 process.exit 会和未关闭的
// 监听句柄抢跑，触发 libuv 断言。生产运行由进程信号关闭，不受影响。
export { server };

/**
 * 优雅关停。
 *
 * 为什么必须有：一次生成要 1-5 分钟，如果部署时 systemctl restart 直接杀进程，
 * 正在生成的那位用户会收到 502（实测踩到过：nginx 报
 * 「upstream prematurely closed connection」，用户看到的就是"生成失败"）。
 *
 * 这里的顺序是：停止接受新连接 → 等手上的请求做完 → 退出。
 * 配套 systemd 需要给足够长的 TimeoutStopSec，否则还是会被 SIGKILL。
 */
let shuttingDown = false;

function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[dread] 收到 ${signal}，停止接受新连接，等待进行中的请求与当前配图完成…`);

  const serverClosed = new Promise((resolve) => server.close(resolve));
  const imageSettled = currentImageJobPromise
    ? currentImageJobPromise.catch(() => {})
    : Promise.resolve();

  Promise.all([serverClosed, imageSettled]).then(() => {
    console.log('[dread] 已关停');
    process.exit(0);
  });

  // 兜底：比 systemd 的 TimeoutStopSec 略短，避免被 SIGKILL
  const graceMs = Math.max(5000, CFG.upstreamTimeoutMs + 10000);
  setTimeout(() => {
    console.error('[dread] 等待超时，强制退出');
    process.exit(1);
  }, graceMs).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));



































