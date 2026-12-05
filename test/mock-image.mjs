/**
 * mock-image.mjs —— 假生图上游，供浏览器验收用。
 *
 * 返回 test/fixtures/mock.png 的 base64，形状与 OpenAI /images/generations 一致
 * （b64_json）。这样测试能跑通"生成配图 → 落盘 → 鉴权取图 → 上屏"整条链路，
 * 又不消耗真实生图额度。
 *
 * 用法：node test/mock-image.mjs [port] [delayMs]
 */

import http from 'node:http';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const PORT = Number(process.argv[2] || 18831);
const DELAY_MS = Number(process.argv[3] || 300);
const HERE = path.dirname(fileURLToPath(import.meta.url));

const PNG = readFileSync(path.join(HERE, 'fixtures', 'mock.png'));
const B64 = PNG.toString('base64');

const invokedDirectly = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);

if (invokedDirectly) {
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      if (!req.url.includes('/images/generations')) {
        res.writeHead(404).end('not found');
        return;
      }
      // 校验鉴权头，保证服务端确实带上了 IMAGE_KEY
      const auth = String(req.headers.authorization || '');
      if (!auth.startsWith('Bearer ')) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end('{"error":"missing key"}');
        return;
      }
      const payload = JSON.stringify({
        created: Math.floor(Date.now() / 1000),
        data: [{ b64_json: B64, size: '320x180', kind: 'image', bytes: PNG.length }],
      });
      const reply = () => {
        res.writeHead(200, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) });
        res.end(payload);
      };
      if (DELAY_MS > 0) setTimeout(reply, DELAY_MS);
      else reply();
    });
  });
  server.listen(PORT, '127.0.0.1', () => console.log(`[mock-image] 假生图上游监听 127.0.0.1:${PORT}`));
}

export { B64 };
