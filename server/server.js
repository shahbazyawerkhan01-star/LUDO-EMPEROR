import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import { RoomManager } from './roomManager';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const PORT = 3000;

const TTS_MAX_TEXT_LENGTH = 200;
const TTS_RATE_LIMIT_MAX = 90;
const TTS_RATE_LIMIT_WINDOW_MS = 60_000;

// Verified authentic country-native Neural Male & Female voices for all 20 supported languages
const NEURAL_VOICES = {
  en: { male: ['en-US-AndrewNeural', 'en-GB-RyanNeural'], female: ['en-US-AriaNeural', 'en-GB-SoniaNeural'] },
  zh: { male: ['zh-CN-YunjianNeural', 'zh-CN-YunxiNeural'], female: ['zh-CN-XiaoxiaoNeural', 'zh-CN-XiaoyiNeural'] },
  hi: { male: ['hi-IN-MadhurNeural'], female: ['hi-IN-SwaraNeural'] },
  es: { male: ['es-MX-JorgeNeural', 'es-ES-AlvaroNeural'], female: ['es-MX-DaliaNeural', 'es-ES-ElviraNeural'] },
  fr: { male: ['fr-FR-HenriNeural'], female: ['fr-FR-DeniseNeural'] },
  ar: { male: ['ar-EG-ShakirNeural', 'ar-SA-HamedNeural'], female: ['ar-EG-SalmaNeural', 'ar-SA-ZariyahNeural'] },
  bn: { male: ['bn-BD-PradeepNeural', 'bn-IN-BashkarNeural'], female: ['bn-IN-TanishaaNeural', 'bn-BD-NabanitaNeural'] },
  pt: { male: ['pt-BR-AntonioNeural'], female: ['pt-BR-FranciscaNeural'] },
  ru: {
    male: ['ru-RU-DmitryNeural', { voice: 'ru-RU-SvetlanaNeural', pitch: '-32Hz', rate: '+1%' }],
    female: ['ru-RU-SvetlanaNeural'],
  },
  ur: { male: ['ur-IN-SalmanNeural', 'ur-PK-AsadNeural'], female: ['ur-IN-GulNeural', 'ur-PK-UzmaNeural'] },
  id: { male: ['id-ID-ArdiNeural'], female: ['id-ID-GadisNeural'] },
  de: { male: ['de-DE-ConradNeural', 'de-DE-KillianNeural'], female: ['de-DE-KatjaNeural', 'de-DE-AmalaNeural'] },
  ja: { male: ['ja-JP-KeitaNeural'], female: ['ja-JP-NanamiNeural'] },
  tr: { male: ['tr-TR-AhmetNeural'], female: ['tr-TR-EmelNeural'] },
  vi: { male: ['vi-VN-NamMinhNeural'], female: ['vi-VN-HoaiMyNeural'] },
  ko: { male: ['ko-KR-InJoonNeural'], female: ['ko-KR-SunHiNeural'] },
  it: { male: ['it-IT-DiegoNeural'], female: ['it-IT-ElsaNeural'] },
  fa: { male: ['fa-IR-FaridNeural'], female: ['fa-IR-DilaraNeural'] },
  ta: { male: ['ta-IN-ValluvarNeural'], female: ['ta-IN-PallaviNeural'] },
  te: { male: ['te-IN-MohanNeural'], female: ['te-IN-ShrutiNeural'] },
};

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

async function synthesizeEdgeNeural(text, voiceSpec, seatIdx = 0) {
  const voiceName = typeof voiceSpec === 'string' ? voiceSpec : voiceSpec.voice;
  const tts = new MsEdgeTTS({ connectionTimeoutMs: 4500, synthesisTimeoutMs: 5500 });
  try {
    await tts.setMetadata(voiceName, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const rateOffsets = ['+3%', '+6%', '+1%'];
    const pitchOffsets = ['+0Hz', '+4Hz', '-4Hz'];
    const seatVariant = Math.abs(Math.floor(seatIdx || 0)) % 3;
    const rate = typeof voiceSpec === 'object' && voiceSpec.rate ? voiceSpec.rate : rateOffsets[seatVariant];
    const pitch = typeof voiceSpec === 'object' && voiceSpec.pitch ? voiceSpec.pitch : pitchOffsets[seatVariant];
    const { audioStream } = tts.toStream(escapeXml(text), {
      rate,
      pitch,
    });
    const chunks = [];
    await new Promise((resolve, reject) => {
      audioStream.on('data', (chunk) => chunks.push(chunk));
      audioStream.on('end', resolve);
      audioStream.on('error', reject);
    });
    const buf = Buffer.concat(chunks);
    if (buf.length < 256) throw new Error('Empty audio stream');
    return buf;
  } finally {
    try {
      tts.close();
    } catch {}
  }
}

export function createTtsLimiter(maxRequests = TTS_RATE_LIMIT_MAX, windowMs = TTS_RATE_LIMIT_WINDOW_MS) {
  const ipBuckets = new Map();

  const cleanupTimer = setInterval(() => {
    const cutoff = Date.now() - windowMs;
    for (const [ip, hits] of ipBuckets.entries()) {
      const recent = hits.filter((ts) => ts >= cutoff);
      if (recent.length === 0) ipBuckets.delete(ip);
      else ipBuckets.set(ip, recent);
    }
  }, 60_000);
  if (typeof cleanupTimer.unref === 'function') cleanupTimer.unref();

  return function checkTtsRateLimit(ip) {
    const now = Date.now();
    const cutoff = now - windowMs;
    const recent = (ipBuckets.get(ip) || []).filter((ts) => ts >= cutoff);
    if (recent.length >= maxRequests) {
      ipBuckets.set(ip, recent);
      const oldest = recent[0] || now;
      return {
        allowed: false,
        retryAfterSec: Math.max(1, Math.ceil((oldest + windowMs - now) / 1000)),
      };
    }
    recent.push(now);
    ipBuckets.set(ip, recent);
    return { allowed: true };
  };
}

export function createLudoCoreServer(options = {}) {
  const rootDir = options.rootDir || ROOT_DIR;
  const app = express();
  const server = http.createServer(app);
  const io = new Server(server, {
    cors: { origin: '*' },
    pingInterval: 10000,
    pingTimeout: 15000,
    maxHttpBufferSize: 1e6,
  });

  app.use(express.json());
  app.use(express.static(path.join(rootDir, 'public'), { index: false }));

  const roomManager = new RoomManager(io, rootDir, options.roomOptions || {});
  const checkTtsLimit = createTtsLimiter(options.ttsMaxPerMin ?? TTS_RATE_LIMIT_MAX);

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'Ludo Dethroned 5-Way Server-Authoritative Engine' });
  });

  app.get('/api/rooms/:code', (req, res) => {
    const summary = roomManager.getRoomSummary(req.params.code);
    if (!summary) return res.status(404).json({ error: 'Room not found' });
    return res.json(summary);
  });

  // High-fidelity native language male/female human Neural TTS endpoint with cache-first delivery
  const ttsAudioCache = new Map();

  app.get('/api/tts', async (req, res) => {
    try {
      const fwd = req.headers['x-forwarded-for'];
      const clientIp = typeof fwd === 'string' ? fwd.split(',')[0].trim() : req.socket.remoteAddress || '127.0.0.1';
      const limitCheck = checkTtsLimit(clientIp);
      if (!limitCheck.allowed) {
        if (limitCheck.retryAfterSec) res.setHeader('Retry-After', String(limitCheck.retryAfterSec));
        return res.status(429).json({ error: 'TTS rate limit exceeded. Try again shortly.' });
      }

      const rawText = String(req.query.text || '').trim();
      const langRaw = String(req.query.lang || 'en').trim().toLowerCase().slice(0, 12);
      const baseLang = langRaw.split(/[-_]/)[0] || 'en';
      const gender = String(req.query.gender || 'male').trim().toLowerCase() === 'female' ? 'female' : 'male';
      const seatIdx = Number.parseInt(String(req.query.seat || '0'), 10) || 0;

      if (!rawText) return res.status(400).send('No text');
      if (rawText.length > TTS_MAX_TEXT_LENGTH) {
        return res.status(400).send(`Text too long (max ${TTS_MAX_TEXT_LENGTH} characters)`);
      }

      const cleanText = rawText
        .replace(/[\u{1F300}-\u{1F9FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]|[\u{1F600}-\u{1F64F}]|[\u{1F680}-\u{1F6FF}]|[\u{FE0F}]/gu, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (!cleanText) return res.status(400).send('Empty text');

      const seatVariant = Math.abs(seatIdx) % 3;
      const cacheKey = `${baseLang}:${gender}:${seatVariant}:${cleanText}`;

      if (ttsAudioCache.has(cacheKey)) {
        res.setHeader('Content-Type', 'audio/mpeg');
        res.setHeader('Cache-Control', 'public, max-age=86400');
        return res.send(ttsAudioCache.get(cacheKey));
      }

      let buffer = null;
      const voicePool = NEURAL_VOICES[baseLang]?.[gender] || NEURAL_VOICES.en[gender];
      // Rotate preferred voice by seat when multiple natural speakers exist (e.g. US/UK or MX/ES or EG/SA)
      const orderedVoices =
        voicePool.length > 1 && seatIdx % 2 === 1 ? [...voicePool.slice(1), voicePool[0]] : voicePool;

      for (const voiceName of orderedVoices) {
        try {
          buffer = await synthesizeEdgeNeural(cleanText, voiceName, seatIdx);
          if (buffer) break;
        } catch {
          // Try next verified voice candidate for this language/gender
        }
      }

      // Secondary network fallback to Google Translate TTS only if Neural TTS is temporarily unreachable
      if (!buffer) {
        const gLangMap = { zh: 'zh-CN' };
        const targetLang = gLangMap[baseLang] || baseLang;
        const ttsUrl = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(cleanText)}&tl=${encodeURIComponent(targetLang)}&client=tw-ob`;
        const ttsRes = await fetch(ttsUrl, {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          },
        });
        if (ttsRes.ok) {
          buffer = Buffer.from(await ttsRes.arrayBuffer());
        }
      }

      if (!buffer || buffer.length === 0) return res.status(502).send('TTS unavailable');

      if (ttsAudioCache.size > 800) {
        const oldest = ttsAudioCache.keys().next().value;
        if (oldest) ttsAudioCache.delete(oldest);
      }
      ttsAudioCache.set(cacheKey, buffer);

      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      return res.send(buffer);
    } catch {
      return res.status(500).send('TTS error');
    }
  });

  io.on('connection', (socket) => {
    roomManager.attachSocketHandlers(socket);
  });

  return { app, server, io, roomManager };
}

async function bootstrap() {
  const { app, server } = createLudoCoreServer();

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.join(ROOT_DIR, 'dist');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      root: ROOT_DIR,
      server: { middlewareMode: true, hmr: false },
      appType: 'custom',
    });
    app.use(vite.middlewares);

    app.get(['/', '/web', '/web.html', '/mobile', '/mobile.html', '*'], async (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/audio/')) return next();
      try {
        const url = req.originalUrl;
        const rawHtml = fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf8');
        const transformed = await vite.transformIndexHtml(url, rawHtml);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(transformed);
      } catch (e) {
        next(e);
      }
    });
  } else {
    app.use(express.static(distDir, { index: false }));
    app.get(['/', '/web', '/web.html', '/mobile', '/mobile.html', '*'], (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/audio/')) return next();
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`[LudoServer] Listening on http://0.0.0.0:${PORT} (${isProd ? 'production' : 'vite-dev'})`);
  });
}

const isEntryScript =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (isEntryScript) {
  bootstrap().catch((err) => {
    console.error('[LudoServer] Failed to start:', err);
    process.exit(1);
  });
}
