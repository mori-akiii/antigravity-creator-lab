import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  calculateStreakDays,
  createDatabase,
  getLessonById,
  listLessons,
  upsertProgress,
} from '../server/db.ts';
import { seedDatabaseIfEmpty } from '../server/seed.ts';
import { synthesizeLessonFromSources } from '../server/services/lessonSynthesizer.ts';

describe('Antigravity Creator Lab core logic', () => {
  it('seeds starter curriculum across content, image, and video tracks', () => {
    const db = createDatabase(':memory:');
    seedDatabaseIfEmpty(db);

    const lessons = listLessons(db);
    assert.ok(lessons.length >= 8);
    assert.ok(lessons.some((l) => l.track === 'content'));
    assert.ok(lessons.some((l) => l.track === 'image'));
    assert.ok(lessons.some((l) => l.track === 'video'));

    for (const lesson of lessons) {
      assert.ok(lesson.durationMinutes >= 15);
      assert.ok(lesson.durationMinutes <= 30);
    }
  });

  it('tracks lesson progress, notes, and streak days', () => {
    const db = createDatabase(':memory:');
    seedDatabaseIfEmpty(db);

    const first = listLessons(db)[0];
    upsertProgress(db, first.id, {
      status: 'completed',
      completedTasks: ['d1-t1', 'd1-t2'],
      notes: 'Tried brand-voice.md in Antigravity!',
      timeSpentSeconds: 900,
    });

    const updated = getLessonById(db, first.id);
    assert.equal(updated?.progress.status, 'completed');
    assert.ok(updated?.progress.notes.includes('brand-voice.md'));
    assert.equal(calculateStreakDays(db), 1);
  });

  it('synthesizes a 15-30 min lesson from search sources in fallback mode', async () => {
    const db = createDatabase(':memory:');
    seedDatabaseIfEmpty(db);

    const prevKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;

    try {
      const lesson = await synthesizeLessonFromSources(db, 'video', [
        {
          id: 'log-1',
          topicId: null,
          track: 'video',
          title: 'Automated Reels Pipeline',
          url: 'https://antigravity.google/docs/mcp/',
          snippet: 'Connect video tools with MCP.',
          sourceType: 'official_docs',
          discoveredAt: new Date().toISOString(),
        },
      ]);

      assert.equal(lesson.track, 'video');
      assert.ok(lesson.durationMinutes >= 15);
      assert.ok(lesson.durationMinutes <= 30);
      assert.ok(lesson.blocks.concept.body.length > 10);
      assert.ok(lesson.blocks.practice.promptTemplate.length > 10);
      assert.ok(lesson.blocks.microTasks.tasks.length > 0);
    } finally {
      if (prevKey) process.env.GEMINI_API_KEY = prevKey;
    }
  });
});
