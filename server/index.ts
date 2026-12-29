import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {
  addSearchTopic,
  calculateStreakDays,
  createDatabase,
  deleteSearchTopic,
  getLessonById,
  getSetting,
  listLessons,
  listSearchLogs,
  listSearchTopics,
  setSetting,
  upsertProgress,
} from './db.ts';
import { seedDatabaseIfEmpty } from './seed.ts';
import { synthesizeLessonFromSources } from './services/lessonSynthesizer.ts';
import {
  resolveGeminiApiKey,
  searchOnlineForTrack,
} from './services/webSearcher.ts';
import type { DashboardData, LessonStatus, Track } from './types.ts';

const PORT = Number(process.env.PORT ?? 3001);
const db = createDatabase();
seedDatabaseIfEmpty(db);

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

function sendJson(
  res: http.ServerResponse,
  statusCode: number,
  data: unknown
): void {
  const body = JSON.stringify(data);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(body);
}

async function readJsonBody(req: http.IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf-8').trim();
  return raw ? JSON.parse(raw) : {};
}

const publicDir = path.resolve(process.cwd(), 'public');

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url ?? '/', `http://localhost:${PORT}`);
  const pathname = reqUrl.pathname;

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    res.end();
    return;
  }

  try {
    // REST API Routes
    if (pathname === '/api/dashboard' && req.method === 'GET') {
      const lessons = listLessons(db);
      const todayLesson =
        lessons.find((l) => l.progress.status !== 'completed') ??
        lessons[lessons.length - 1] ??
        null;

      const completedLessons = lessons.filter(
        (l) => l.progress.status === 'completed'
      );
      const totalSeconds = lessons.reduce(
        (acc, l) => acc + l.progress.timeSpentSeconds,
        0
      );

      const trackStats: DashboardData['trackStats'] = {
        content: { completed: 0, total: 0 },
        image: { completed: 0, total: 0 },
        video: { completed: 0, total: 0 },
      };

      for (const l of lessons) {
        trackStats[l.track].total++;
        if (l.progress.status === 'completed') {
          trackStats[l.track].completed++;
        }
      }

      const payload: DashboardData = {
        todayLesson,
        streakDays: calculateStreakDays(db),
        completedCount: completedLessons.length,
        totalCount: lessons.length,
        totalMinutesLearned: Math.round(totalSeconds / 60),
        trackStats,
        hasGeminiKey: Boolean(resolveGeminiApiKey(db)),
        schedulerEnabled: getSetting(db, 'scheduler_enabled') !== 'false',
        lastAutoSyncAt: getSetting(db, 'last_auto_sync_at'),
      };
      sendJson(res, 200, payload);
      return;
    }

    if (pathname === '/api/lessons' && req.method === 'GET') {
      const track = reqUrl.searchParams.get('track') as Track | null;
      const validTrack =
        track === 'content' || track === 'image' || track === 'video'
          ? track
          : undefined;
      sendJson(res, 200, listLessons(db, validTrack));
      return;
    }

    const lessonMatch = pathname.match(/^\/api\/lessons\/([^/]+)$/);
    if (lessonMatch && req.method === 'GET') {
      const lesson = getLessonById(db, decodeURIComponent(lessonMatch[1]));
      if (!lesson) {
        sendJson(res, 404, { error: 'Lesson not found' });
        return;
      }
      sendJson(res, 200, lesson);
      return;
    }

    const progressMatch = pathname.match(/^\/api\/lessons\/([^/]+)\/progress$/);
    if (progressMatch && req.method === 'POST') {
      const id = decodeURIComponent(progressMatch[1]);
      const lesson = getLessonById(db, id);
      if (!lesson) {
        sendJson(res, 404, { error: 'Lesson not found' });
        return;
      }
      const body = (await readJsonBody(req)) as {
        status?: LessonStatus;
        completedTasks?: string[];
        notes?: string;
        timeSpentSeconds?: number;
      };
      const updated = upsertProgress(db, id, body);
      sendJson(res, 200, updated);
      return;
    }

    if (pathname === '/api/discover/refresh' && req.method === 'POST') {
      const body = (await readJsonBody(req)) as {
        track?: Track;
        keyword?: string;
      };
      const track: Track =
        body.track === 'content' ||
        body.track === 'image' ||
        body.track === 'video'
          ? body.track
          : 'content';

      const logs = await searchOnlineForTrack(db, track, body.keyword);
      const lesson = await synthesizeLessonFromSources(db, track, logs);
      setSetting(db, 'last_auto_sync_at', new Date().toISOString());

      sendJson(res, 200, {
        lesson: getLessonById(db, lesson.id),
        discoveredSources: logs,
      });
      return;
    }

    if (pathname === '/api/discover/logs' && req.method === 'GET') {
      sendJson(res, 200, listSearchLogs(db, 30));
      return;
    }

    if (pathname === '/api/topics' && req.method === 'GET') {
      sendJson(res, 200, listSearchTopics(db));
      return;
    }

    if (pathname === '/api/topics' && req.method === 'POST') {
      const body = (await readJsonBody(req)) as {
        keyword?: string;
        track?: Track;
      };
      if (!body.keyword || !body.keyword.trim()) {
        sendJson(res, 400, { error: 'Keyword is required' });
        return;
      }
      const track: Track =
        body.track === 'content' ||
        body.track === 'image' ||
        body.track === 'video'
          ? body.track
          : 'content';
      const topic = {
        id: `topic-${crypto.randomUUID().slice(0, 8)}`,
        keyword: body.keyword.trim(),
        track,
        enabled: true,
      };
      addSearchTopic(db, topic);
      sendJson(res, 201, { ...topic, lastSearchedAt: null });
      return;
    }

    const topicDeleteMatch = pathname.match(/^\/api\/topics\/([^/]+)$/);
    if (topicDeleteMatch && req.method === 'DELETE') {
      deleteSearchTopic(db, decodeURIComponent(topicDeleteMatch[1]));
      res.writeHead(204);
      res.end();
      return;
    }

    if (pathname === '/api/settings' && req.method === 'POST') {
      const body = (await readJsonBody(req)) as {
        geminiApiKey?: string;
        schedulerEnabled?: boolean;
      };
      if (typeof body.geminiApiKey === 'string') {
        setSetting(db, 'gemini_api_key', body.geminiApiKey.trim());
      }
      if (typeof body.schedulerEnabled === 'boolean') {
        setSetting(db, 'scheduler_enabled', String(body.schedulerEnabled));
      }
      sendJson(res, 200, {
        hasGeminiKey: Boolean(resolveGeminiApiKey(db)),
        schedulerEnabled: getSetting(db, 'scheduler_enabled') !== 'false',
      });
      return;
    }

    // Static files from public/
    const safePath =
      pathname === '/' ? '/index.html' : pathname.replace(/\.\./g, '');
    let filePath = path.join(publicDir, safePath);
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(publicDir, 'index.html');
    }
    const ext = path.extname(filePath);
    const contentType = MIME_TYPES[ext] ?? 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': contentType });
    fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    sendJson(res, 500, {
      error: err instanceof Error ? err.message : 'Internal server error',
    });
  }
});

// Daily auto-sync check (runs every 30 minutes, triggers once per day after 08:00 HKT)
const TRACK_ROTATION: Track[] = ['content', 'image', 'video'];
setInterval(async () => {
  if (getSetting(db, 'scheduler_enabled') === 'false') return;
  const hktDate = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Hong_Kong',
  }).format(new Date());
  const hktHour = Number(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Hong_Kong',
      hour: 'numeric',
      hour12: false,
    }).format(new Date())
  );
  const lastSyncDate = (getSetting(db, 'last_auto_sync_at') ?? '').slice(0, 10);
  if (hktHour >= 8 && lastSyncDate !== hktDate) {
    const track = TRACK_ROTATION[new Date().getDate() % TRACK_ROTATION.length];
    try {
      const logs = await searchOnlineForTrack(db, track);
      await synthesizeLessonFromSources(db, track, logs);
      setSetting(db, 'last_auto_sync_at', new Date().toISOString());
    } catch (err) {
      console.error('[Scheduler] Daily sync failed:', err);
    }
  }
}, 30 * 60 * 1000);

server.listen(PORT, () => {
  console.log(`Antigravity Creator Lab running at http://localhost:${PORT}`);
});
