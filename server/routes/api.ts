import type { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import { Router } from 'express';
import {
  addSearchTopic,
  calculateStreakDays,
  deleteSearchTopic,
  getLessonById,
  getSetting,
  listLessons,
  listSearchLogs,
  listSearchTopics,
  setSetting,
  upsertProgress,
} from '../db.js';
import { synthesizeLessonFromSources } from '../services/lessonSynthesizer.js';
import { resolveGeminiApiKey, searchOnlineForTrack } from '../services/webSearcher.js';
import type { DashboardData, LessonStatus, Track } from '../types.js';

export function createApiRouter(db: DatabaseSync): Router {
  const router = Router();

  router.get('/dashboard', (_req, res) => {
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

    res.json(payload);
  });

  router.get('/lessons', (req, res) => {
    const track = req.query.track as Track | undefined;
    const validTrack =
      track === 'content' || track === 'image' || track === 'video'
        ? track
        : undefined;
    res.json(listLessons(db, validTrack));
  });

  router.get('/lessons/:id', (req, res) => {
    const lesson = getLessonById(db, req.params.id);
    if (!lesson) {
      res.status(404).json({ error: 'Lesson not found' });
      return;
    }
    res.json(lesson);
  });

  router.post('/lessons/:id/progress', (req, res) => {
    const lesson = getLessonById(db, req.params.id);
    if (!lesson) {
      res.status(404).json({ error: 'Lesson not found' });
      return;
    }

    const body = req.body as {
      status?: LessonStatus;
      completedTasks?: string[];
      notes?: string;
      timeSpentSeconds?: number;
    };

    const updated = upsertProgress(db, req.params.id, {
      status: body.status,
      completedTasks: body.completedTasks,
      notes: body.notes,
      timeSpentSeconds: body.timeSpentSeconds,
    });

    res.json(updated);
  });

  router.post('/discover/refresh', async (req, res) => {
    try {
      const body = (req.body ?? {}) as { track?: Track; keyword?: string };
      const track: Track =
        body.track === 'content' ||
        body.track === 'image' ||
        body.track === 'video'
          ? body.track
          : 'content';

      const logs = await searchOnlineForTrack(db, track, body.keyword);
      const lesson = await synthesizeLessonFromSources(db, track, logs);
      setSetting(db, 'last_auto_sync_at', new Date().toISOString());

      res.json({
        lesson: getLessonById(db, lesson.id),
        discoveredSources: logs,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Discovery failed',
      });
    }
  });

  router.get('/discover/logs', (_req, res) => {
    res.json(listSearchLogs(db, 30));
  });

  router.get('/topics', (_req, res) => {
    res.json(listSearchTopics(db));
  });

  router.post('/topics', (req, res) => {
    const body = req.body as { keyword?: string; track?: Track };
    if (!body.keyword || !body.keyword.trim()) {
      res.status(400).json({ error: 'Keyword is required' });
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
    res.status(201).json({ ...topic, lastSearchedAt: null });
  });

  router.delete('/topics/:id', (req, res) => {
    deleteSearchTopic(db, req.params.id);
    res.status(204).end();
  });

  router.post('/settings', (req, res) => {
    const body = req.body as {
      geminiApiKey?: string;
      schedulerEnabled?: boolean;
    };

    if (typeof body.geminiApiKey === 'string') {
      setSetting(db, 'gemini_api_key', body.geminiApiKey.trim());
    }
    if (typeof body.schedulerEnabled === 'boolean') {
      setSetting(db, 'scheduler_enabled', String(body.schedulerEnabled));
    }

    res.json({
      hasGeminiKey: Boolean(resolveGeminiApiKey(db)),
      schedulerEnabled: getSetting(db, 'scheduler_enabled') !== 'false',
    });
  });

  return router;
}
