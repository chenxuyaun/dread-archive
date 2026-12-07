/**
 * imagery.mjs —— 副本配图生成。
 *
 * 一个副本配几张图：场景 1 张 + 角色/实体若干张。缺了图，副本只有字，读起来是"不完整"的。
 *
 * 设计取舍：
 *   1. **不放在 /api/generate 里**。文字 90 秒、每张图 30 秒量级，
 *      串在一起用户要等好几分钟才看到任何东西。所以拆成
 *      /api/illustrate 按目标单张生成，前端逐个请求、逐张填坑。
 *   2. 图落盘到 data/images/<caseKey>/<target>.<ext>，库里只存相对路径。
 *      不把 base64 塞库：一张图 170KB+，几十个副本就能把 SQLite 撑得很难看。
 *   3. 提示词里强制 "no text"：模型爱往图上写字，中文写出来必是乱码。
 *   4. 上游走 OpenAI 兼容的 /images/generations；muse2api 实测返回 b64_json(WEBP)。
 *      也兼容返回 url 的网关。
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { httpsRequest } from './oauth.mjs';

/* ─────────────────────────────────────────── 配置 ───────────────────── */

export function loadImageConfig(env = process.env) {
  const base = String(env.IMAGE_BASE_URL ?? '').trim().replace(/\/+$/, '');
  const key = String(env.IMAGE_KEY ?? '').trim();
  return {
    base,
    endpoint: base ? `${base}/images/generations` : '',
    key,
    model: String(env.IMAGE_MODEL ?? 'muse-image').trim() || 'muse-image',
    size: String(env.IMAGE_SIZE ?? '1024x576').trim(),
    proxy: String(env.IMAGE_PROXY ?? '').trim(),
    timeoutMs: Math.min(600000, Math.max(10000, Number(env.IMAGE_TIMEOUT_MS) || 135000)),
    /** 单张失败自动重试次数。上游偶发抽风比一直坏更常见，重试一次能救回来 */
    retries: Math.min(2, Math.max(0, Number(env.IMAGE_RETRIES) || 1)),
    /** 单个副本最多生成几张：1 场景 + N 实体。太多会排很久（上游并发可能只有 1） */
    maxImages: Math.min(8, Math.max(1, Number(env.IMAGE_MAX) || 4)),
    enabled: Boolean(base && key),
  };
}

/* ─────────────────────────────────────────── 提示词 ─────────────────── */

/** 各维度的画面语言，和 catalog 里的维度说明保持同一套世界观 */
const DIMENSION_VISUAL = {
  现实层: 'ordinary real-world location, one single detail visibly wrong',
  镜像层: 'mirror-inverted architecture, symmetrical duplication, letters reversed',
  梦境层: 'memory-warped space, seasons shifting, one anchor object perfectly still',
  时间夹层: 'several eras layered in one room, furniture from different decades',
  规则层: 'mundane room covered in posted notices and rules, oppressive order',
  异界层: 'terrain outside the real world, visible boundary, unseasonal light',
  现代都市: 'contemporary Chinese megacity, elevated roads, transit hubs, public facilities, realistic present-day details',
  武道秘境: 'martial trial realm, training arena, carved stone, measurable qi patterns, readable combat space',
  凡俗界: 'ancient Chinese market town beside a mountain range, ordinary people and subtle cultivation traces',
  宗门洞天: 'Chinese cultivation sect sanctuary, halls, spirit fields, mountain courtyard and visible formation lines',
  上古遗境: 'ancient Chinese cultivation ruins, worn inscriptions, broken artifacts and a coherent formation layout',
};

const STYLE_VISUAL = {
  中式恐怖: 'Chinese folk horror, red banners, ancestral shrine, decaying courtyard',
  日式怪谈: 'Japanese kaidan, wet wood, paper screens, subtle wrongness',
  克苏鲁: 'cosmic horror, non-euclidean architecture, muted teal and grey',
  无限流: 'liminal space, endless corridor, fluorescent light, dread',
  自定义: 'atmospheric horror',
  现代武道: 'modern Chinese urban martial arts, grounded cinematic action, contemporary city lights',
  赛博武道: 'near-future Chinese city, martial energy effects, restrained neon and grounded technology',
  热血竞技: 'high-stakes martial tournament, athletic fighters, dramatic arena lighting',
  城市暗战: 'modern city power struggle, covert operation, realistic urban night scene',
  古典仙侠: 'classical Chinese xianxia, mountain sect, restrained jade and gold spiritual energy',
  东方玄幻: 'Chinese eastern fantasy, ancient landscapes, cultivation artifacts, cinematic scale',
  水墨志怪: 'Chinese ink-inspired fantasy concept art, misted mountains, mineral pigments, elegant brush texture',
  山海异闻: 'mythic Chinese mountains and strange beasts, ancient geography, richly detailed fantasy illustration',
};

/** 通用负面/风格尾巴 */
const GENRE_TAIL = {
  horror: 'atmospheric horror concept art, cinematic lighting, muted desaturated palette, high detail, 35mm film grain',
  urban_martial: 'modern Chinese high martial fantasy concept art, cinematic realism, slate and amber palette, readable action, high detail',
  cultivation: 'Chinese xianxia cultivation fantasy concept art, cinematic painterly detail, jade and warm gold palette, high detail',
};
const TAIL = 'no text, no watermark, no logo, no caption, no UI';

function baseStyle(record) {
  const style = STYLE_VISUAL[record.style] || STYLE_VISUAL['中式恐怖'];
  const dimension = DIMENSION_VISUAL[record.dimension] || DIMENSION_VISUAL['现实层'];
  const genreTail = GENRE_TAIL[record.genre] || GENRE_TAIL.horror;
  return `${style}, ${dimension}, ${genreTail}`;
}

/**
 * 生成某个目标的画面提示词。
 * 注意：这里只喂「够画出来」的信息，不要把整个副本塞进去——
 * 提示词太长反而会让模型抓不住重点。
 */
export function buildImagePrompt(record, target) {
  const scene = `${record.place || '废弃建筑'}`;
  const base = baseStyle(record);

  if (target === 'scene') {
    const hint = String(record.intro || '').replace(/\s+/g, ' ').slice(0, 120);
    return [
      `Wide establishing shot of ${scene}.`,
      base + '.',
      `Story driver: ${String(record.fear || '记忆与身份')}.`,
      hint ? `Scene context: ${hint}` : '',
      TAIL,
    ]
      .filter(Boolean)
      .join(' ');
  }

  if (target.startsWith('entity-')) {
    const index = Number(target.split('-')[1]) || 0;
    const entity = (record.entities || [])[index] || {};
    if (!entity.name) return null;
    const form = String(entity.form || '').slice(0, 120);
    const behavior = String(entity.behavior || '').slice(0, 80);
    return [
      `Character or creature concept art: ${entity.name}, located in ${scene}.`,
      form ? `Appearance: ${form}.` : '',
      behavior ? `Behavior hint: ${behavior}.` : '',
      base + '.',
      'Single subject, centered, full body readable at thumbnail size.',
      record.genre === 'cultivation' ? 'Mythic and elegant, not horror-coded.' : record.genre === 'urban_martial' ? 'Dynamic and grounded, no gore.' : 'Unsettling but not gory.',
      TAIL,
    ]
      .filter(Boolean)
      .join(' ');
  }

  if (target === 'prop') {
    return [
      `Close-up of an ominous object from ${scene}: ${String(record.reward || 'a keepsake').slice(0, 80)}.`,
      base + '.',
      'Still life, shallow depth of field, single object on old wood.',
      TAIL,
    ]
      .filter(Boolean)
      .join(' ');
  }

  return null;
}

/** 根据一份副本列出该画哪些图（不含提示词），最多 maxImages 张 */
export function planImages(record, maxImages) {
  const targets = [{ target: 'scene', kind: '场景', label: `${record.place || '副本'} · 场景` }];
  const entities = Array.isArray(record.entities) ? record.entities : [];
  entities.slice(0, Math.max(0, maxImages - 1)).forEach((entity, index) => {
    targets.push({ target: `entity-${index}`, kind: record.genre === 'horror' || !record.genre ? '怪物' : '角色/实体', label: entity.name || `实体 ${index + 1}` });
  });
  return targets.slice(0, maxImages);
}

/* ─────────────────────────────────────────── 调用上游 ───────────────── */

function sniffMime(buffer) {
  if (buffer.length > 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (buffer.length > 8 && buffer[0] === 0x89 && buffer.toString('ascii', 1, 4) === 'PNG') return 'image/png';
  if (buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8) return 'image/jpeg';
  if (buffer.length > 6 && buffer.toString('ascii', 0, 3) === 'GIF') return 'image/gif';
  return null;
}

const EXT = { 'image/webp': 'webp', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif' };

/**
 * 生成一张图，返回 { buffer, mime }。
 * 失败抛错，由调用方把 status=failed 记进库，前端据此显示"这张没画出来"。
 *
 * 带一次自动重试：上游偶发超时（实测 180 秒卡住一次，紧接着 31 秒就正常）
 * 用户看不到任何原因，只会觉得"图没出来"。重试一次能把这类抖动吃掉。
 */
export async function generateImage({ config, prompt }) {
  if (!config.enabled) throw new Error('生图通道未配置');

  const attempts = 1 + (config.retries || 0);
  let lastError = null;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await generateOnce({ config, prompt });
    } catch (err) {
      lastError = err;
      // 鉴权/参数这类错误重试没用，直接抛
      if (/未配置|HTTP 40[01]|HTTP 40[34]/.test(String(err?.message || ''))) throw err;
      if (attempt < attempts) {
        console.error(`[dread] 生图第 ${attempt} 次失败，重试：${String(err?.message || err).slice(0, 120)}`);
      }
    }
  }
  throw lastError;
}

async function generateOnce({ config, prompt }) {

  const payload = JSON.stringify({
    model: config.model,
    prompt,
    size: config.size,
    n: 1,
    response_format: 'b64_json',
  });

  const res = await httpsRequest('POST', config.endpoint, {
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.key}`,
      Accept: 'application/json',
    },
    body: payload,
    proxy: config.proxy,
    // 生图一张要几十秒，不能沿用 OAuth 那种十几秒的超时
    timeoutMs: config.timeoutMs,
  });

  if (res.status !== 200) {
    // 不回原始报文（可能含账号信息），只给状态码
    throw new Error(`生图上游返回 HTTP ${res.status}`);
  }

  let json;
  try {
    json = JSON.parse(res.text);
  } catch {
    throw new Error('生图上游返回的不是 JSON');
  }

  const item = json?.data?.[0];
  if (!item) throw new Error('生图上游没有返回图片数据');

  if (typeof item.b64_json === 'string' && item.b64_json) {
    const buffer = Buffer.from(item.b64_json, 'base64');
    const mime = sniffMime(buffer) || 'image/png';
    if (buffer.length < 1024) throw new Error('生图返回的图片数据过小，可能失败');
    return { buffer, mime };
  }

  if (typeof item.url === 'string' && item.url) {
    const fetched = await httpsRequest('GET', item.url, { proxy: config.proxy });
    if (fetched.status !== 200) throw new Error(`下载生成图失败：HTTP ${fetched.status}`);
    // 这里拿到的是文本，二进制得用另一种方式取；先明确拒绝，避免存进损坏文件
    throw new Error('上游只返回了 url，当前仅支持 b64_json');
  }

  throw new Error('生图响应里既没有 b64_json 也没有 url');
}

/**
 * 落盘。返回相对 data/images 的路径与 mime。
 * 文件名用 target，天然幂等：同一副本同一目标只会有一张。
 */
export function saveImage({ rootDir, caseKey, target, buffer, mime }) {
  const dir = join(rootDir, caseKey);
  mkdirSync(dir, { recursive: true });
  const ext = EXT[mime] || 'bin';
  const rel = `${caseKey}/${target}.${ext}`;
  writeFileSync(join(rootDir, rel), buffer);
  return { rel, mime };
}
