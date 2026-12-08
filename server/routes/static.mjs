/**
 * routes/static.mjs —— dist/ 静态文件。
 */

import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join, normalize, sep } from 'node:path';

import { PUBLIC_DIR } from '../config.mjs';
import { sendJson } from '../lib/http.mjs';

export const MIME = {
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

export const CONTENT_SECURITY_POLICY =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

export async function serveStatic(req, res, pathname) {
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
    'Content-Security-Policy': CONTENT_SECURITY_POLICY,
  });
  res.end(buf);
}
