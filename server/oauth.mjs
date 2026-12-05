/**
 * oauth.mjs —— linux.do（OpenID Connect）登录。
 *
 * linux.do 的 Connect 是标准 OIDC：
 *   授权 https://connect.linux.do/oauth2/authorize
 *   换 token https://connect.linux.do/oauth2/token
 *   用户信息 https://connect.linux.do/api/user
 * 支持的 scope：openid / profile / email；支持 PKCE(S256)。
 *
 * 为什么自己写代理请求而不用现成库：
 *   这台服务器解析 linux.do 会被污染到 Facebook 的地址段（实测），
 *   直连必然超时，必须走本机 mihomo（127.0.0.1:7897，Basic 认证）。
 *   项目是零依赖的，不想为了两三个请求引入整个代理库，
 *   所以这里用 http CONNECT + tls 自己打隧道，约 40 行。
 *
 * 安全约定：
 *   - state 一次性，存在库里，回调时必须取出即删
 *   - PKCE verifier 跟着 state 一起存，回调时校验
 *   - client_secret 只在服务端，绝不进前端
 */

import http from 'node:http';
import https from 'node:https';
import tls from 'node:tls';
import { URL } from 'node:url';

/* ─────────────────────────────────────────── 通过代理发请求 ─────────── */

const TIMEOUT_MS = 20000;

/** 在代理上开一条到 targetHost:targetPort 的 CONNECT 隧道；https 目标再套 TLS */
function tunnel(proxyUrl, targetHost, targetPort, secure, timeoutMs) {
  return new Promise((resolve, reject) => {
    const proxy = new URL(proxyUrl);
    const headers = {};
    if (proxy.username) {
      const credential = `${decodeURIComponent(proxy.username)}:${decodeURIComponent(proxy.password)}`;
      headers['Proxy-Authorization'] = `Basic ${Buffer.from(credential).toString('base64')}`;
    }
    const req = http.request({
      host: proxy.hostname,
      port: Number(proxy.port || 80),
      method: 'CONNECT',
      path: `${targetHost}:${targetPort}`,
      headers,
      timeout: timeoutMs,
    });
    req.on('connect', (res, socket) => {
      if (res.statusCode !== 200) {
        socket.destroy();
        reject(new Error(`代理 CONNECT 失败：HTTP ${res.statusCode}`));
        return;
      }
      if (!secure) {
        // http 目标：隧道里直接跑明文
        resolve(socket);
        return;
      }
      const tlsSocket = tls.connect({ socket, servername: targetHost });
      tlsSocket.once('secureConnect', () => resolve(tlsSocket));
      tlsSocket.once('error', reject);
    });
    req.on('timeout', () => {
      req.destroy(new Error('代理连接超时'));
    });
    req.on('error', reject);
    req.end();
  });
}

/**
 * 发一个 HTTP/HTTPS 请求（可选走代理），返回 { status, headers, text }。
 *
 * 协议按 URL 判定，不能一律用 https：
 * 自建的图像/模型网关常常是 http://127.0.0.1:PORT，
 * 一律走 TLS 会报 "wrong version number"（实测踩到过）。
 *
 * timeoutMs 由调用方决定：OAuth 交换十几秒就够，生图要几十秒。
 * 早先这里写死 20 秒，结果生图必然超时。
 */
export function httpsRequest(method, urlStr, { headers = {}, body = null, proxy = '', timeoutMs = TIMEOUT_MS } = {}) {
  const url = new URL(urlStr);
  const secure = url.protocol === 'https:';
  const transport = secure ? https : http;
  const defaultPort = secure ? 443 : 80;
  const payload = body == null ? null : Buffer.from(String(body), 'utf8');
  const finalHeaders = { ...headers };
  if (payload) finalHeaders['Content-Length'] = payload.length;

  const base = {
    method,
    host: url.hostname,
    port: url.port || defaultPort,
    path: `${url.pathname}${url.search}`,
    headers: finalHeaders,
    timeout: timeoutMs,
  };

  return new Promise((resolve, reject) => {
    const handle = (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text: Buffer.concat(chunks).toString('utf8') }));
    };

    if (proxy) {
      tunnel(proxy, url.hostname, base.port, secure, timeoutMs)
        .then((socket) => {
          const req = transport.request({ ...base, createConnection: () => socket });
          req.on('response', handle);
          req.on('timeout', () => req.destroy(new Error('请求超时')));
          req.on('error', reject);
          if (payload) req.write(payload);
          req.end();
        })
        .catch(reject);
      return;
    }

    const req = transport.request(base);
    req.on('response', handle);
    req.on('timeout', () => req.destroy(new Error('请求超时')));
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

/* ─────────────────────────────────────────── 配置 ───────────────────── */

export const DEFAULT_ENDPOINTS = {
  authorize: 'https://connect.linux.do/oauth2/authorize',
  token: 'https://connect.linux.do/oauth2/token',
  userinfo: 'https://connect.linux.do/api/user',
};

/**
 * 从环境变量读配置。没配齐时 enabled=false，前端会隐藏入口，
 * 而不是给一个点了就报错的按钮。
 */
export function loadOauthConfig(env = process.env) {
  const clientId = String(env.LINUXDO_CLIENT_ID ?? '').trim();
  const clientSecret = String(env.LINUXDO_CLIENT_SECRET ?? '').trim();
  const redirectUrl = String(env.LINUXDO_REDIRECT_URL ?? '').trim();
  const proxy = String(env.OAUTH_PROXY ?? '').trim();
  const scope = String(env.LINUXDO_SCOPE ?? 'openid profile email').trim();
  return {
    clientId,
    clientSecret,
    redirectUrl,
    proxy,
    scope,
    enabled: Boolean(clientId && clientSecret && redirectUrl),
    endpoints: {
      authorize: String(env.LINUXDO_AUTHORIZE_URL ?? DEFAULT_ENDPOINTS.authorize).trim(),
      token: String(env.LINUXDO_TOKEN_URL ?? DEFAULT_ENDPOINTS.token).trim(),
      userinfo: String(env.LINUXDO_USERINFO_URL ?? DEFAULT_ENDPOINTS.userinfo).trim(),
    },
  };
}

/* ─────────────────────────────────────────── PKCE / 授权链接 ────────── */

export function base64url(buffer) {
  return buffer.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function buildAuthorizeUrl({ config, state, codeChallenge }) {
  const url = new URL(config.endpoints.authorize);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', config.clientId);
  url.searchParams.set('redirect_uri', config.redirectUrl);
  url.searchParams.set('scope', config.scope);
  url.searchParams.set('state', state);
  url.searchParams.set('code_challenge', codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');
  return url.toString();
}

/* ─────────────────────────────────────────── 换 token / 取用户 ──────── */

export async function exchangeCode({ config, code, codeVerifier }) {
  const params = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: config.redirectUrl,
    client_id: config.clientId,
  });
  if (codeVerifier) params.set('code_verifier', codeVerifier);

  const headers = { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' };
  // client_secret_basic 是 linux.do 支持的第一种方式；用 Basic 头更省事
  const basic = Buffer.from(`${config.clientId}:${config.clientSecret}`).toString('base64');
  headers.Authorization = `Basic ${basic}`;

  const res = await httpsRequest('POST', config.endpoints.token, {
    headers,
    body: params.toString(),
    proxy: config.proxy,
  });

  if (res.status !== 200) {
    throw new Error(`换取 token 失败：HTTP ${res.status} ${res.text.slice(0, 200)}`);
  }
  let json;
  try {
    json = JSON.parse(res.text);
  } catch {
    throw new Error('token 端点返回的不是 JSON');
  }
  if (!json.access_token) throw new Error('token 响应里没有 access_token');
  return json;
}

export async function fetchUserinfo({ config, accessToken }) {
  const res = await httpsRequest('GET', config.endpoints.userinfo, {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
    proxy: config.proxy,
  });
  if (res.status !== 200) throw new Error(`读取用户信息失败：HTTP ${res.status}`);
  let json;
  try {
    json = JSON.parse(res.text);
  } catch {
    throw new Error('用户信息端返回的不是 JSON');
  }
  if (!json.sub) throw new Error('用户信息里缺少 sub');
  return json;
}

/** 从 OIDC 用户信息里取出我们要存的东西 */
export function normalizeProfile(info) {
  return {
    sub: String(info.sub),
    username: String(info.username || info.login || `linuxdo_${String(info.sub).slice(0, 8)}`),
    displayName: String(info.name || info.username || info.login || 'linux.do 用户'),
    email: info.email ? String(info.email).toLowerCase() : null,
    avatarUrl: info.avatar_url ? String(info.avatar_url) : null,
  };
}
