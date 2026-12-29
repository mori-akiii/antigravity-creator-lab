import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import type {
  LessonBlocks,
  LessonRecord,
  LessonSource,
  LessonStatus,
  LessonWithProgress,
  Platform,
  ProgressRecord,
  SearchLogItem,
  SearchTopic,
  Track,
} from './types.ts';

export function createDatabase(dbPath?: string): DatabaseSync {
  const resolvedPath =
    dbPath ?? path.resolve(process.cwd(), 'data', 'learning-space.db');

  if (resolvedPath !== ':memory:') {
    fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
  }

  const db = new DatabaseSync(resolvedPath);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS lessons (
      id TEXT PRIMARY KEY,
      day_number INTEGER NOT NULL,
      track TEXT NOT NULL,
      platform TEXT NOT NULL,
      title TEXT NOT NULL,
      summary TEXT NOT NULL,
      duration_minutes INTEGER NOT NULL,
      blocks_json TEXT NOT NULL,
      source_urls_json TEXT NOT NULL,
      is_ai_generated INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS progress (
      lesson_id TEXT PRIMARY KEY,
      status TEXT NOT NULL DEFAULT 'not_started',
      completed_tasks_json TEXT NOT NULL DEFAULT '[]',
      notes TEXT NOT NULL DEFAULT '',
      time_spent_seconds INTEGER NOT NULL DEFAULT 0,
      completed_at TEXT,
      FOREIGN KEY (lesson_id) REFERENCES lessons(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS search_topics (
      id TEXT PRIMARY KEY,
      keyword TEXT NOT NULL,
      track TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      last_searched_at TEXT
    );

    CREATE TABLE IF NOT EXISTS search_logs (
      id TEXT PRIMARY KEY,
      topic_id TEXT,
      track TEXT NOT NULL,
      title TEXT NOT NULL,
      url TEXT NOT NULL,
      snippet TEXT NOT NULL,
      source_type TEXT NOT NULL,
      discovered_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  return db;
}

interface LessonRow {
  id: string;
  day_number: number;
  track: Track;
  platform: Platform;
  title: string;
  summary: string;
  duration_minutes: number;
  blocks_json: string;
  source_urls_json: string;
  is_ai_generated: number;
  created_at: string;
  p_status: LessonStatus | null;
  p_completed_tasks_json: string | null;
  p_notes: string | null;
  p_time_spent_seconds: number | null;
  p_completed_at: string | null;
}

function mapLessonRow(row: LessonRow): LessonWithProgress {
  const blocks = JSON.parse(row.blocks_json) as LessonBlocks;
  const sources = JSON.parse(row.source_urls_json) as LessonSource[];
  const progress: ProgressRecord = {
    lessonId: row.id,
    status: row.p_status ?? 'not_started',
    completedTasks: row.p_completed_tasks_json
      ? (JSON.parse(row.p_completed_tasks_json) as string[])
      : [],
    notes: row.p_notes ?? '',
    timeSpentSeconds: row.p_time_spent_seconds ?? 0,
    completedAt: row.p_completed_at ?? null,
  };

  return {
    id: row.id,
    dayNumber: row.day_number,
    track: row.track,
    platform: row.platform,
    title: row.title,
    summary: row.summary,
    durationMinutes: row.duration_minutes,
    blocks,
    sources,
    isAiGenerated: row.is_ai_generated === 1,
    createdAt: row.created_at,
    progress,
  };
}

export function listLessons(
  db: DatabaseSync,
  track?: Track
): LessonWithProgress[] {
  const baseQuery = `
    SELECT l.*,
      p.status AS p_status,
      p.completed_tasks_json AS p_completed_tasks_json,
      p.notes AS p_notes,
      p.time_spent_seconds AS p_time_spent_seconds,
      p.completed_at AS p_completed_at
    FROM lessons l
    LEFT JOIN progress p ON p.lesson_id = l.id
  `;

  const rows = track
    ? (db
        .prepare(`${baseQuery} WHERE l.track = ? ORDER BY l.day_number ASC`)
        .all(track) as LessonRow[])
    : (db
        .prepare(`${baseQuery} ORDER BY l.day_number ASC`)
        .all() as LessonRow[]);

  return rows.map(mapLessonRow);
}

export function getLessonById(
  db: DatabaseSync,
  id: string
): LessonWithProgress | null {
  const row = db
    .prepare(
      `
      SELECT l.*,
        p.status AS p_status,
        p.completed_tasks_json AS p_completed_tasks_json,
        p.notes AS p_notes,
        p.time_spent_seconds AS p_time_spent_seconds,
        p.completed_at AS p_completed_at
      FROM lessons l
      LEFT JOIN progress p ON p.lesson_id = l.id
      WHERE l.id = ?
    `
    )
    .get(id) as LessonRow | undefined;

  return row ? mapLessonRow(row) : null;
}

export function insertLesson(
  db: DatabaseSync,
  lesson: LessonRecord
): void {
  db.prepare(
    `
    INSERT INTO lessons (
      id, day_number, track, platform, title, summary,
      duration_minutes, blocks_json, source_urls_json, is_ai_generated, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `
  ).run(
    lesson.id,
    lesson.dayNumber,
    lesson.track,
    lesson.platform,
    lesson.title,
    lesson.summary,
    lesson.durationMinutes,
    JSON.stringify(lesson.blocks),
    JSON.stringify(lesson.sources),
    lesson.isAiGenerated ? 1 : 0,
    lesson.createdAt
  );
}

export function upsertProgress(
  db: DatabaseSync,
  lessonId: string,
  patch: {
    status?: LessonStatus;
    completedTasks?: string[];
    notes?: string;
    timeSpentSeconds?: number;
  }
): ProgressRecord {
  const existing = db
    .prepare('SELECT * FROM progress WHERE lesson_id = ?')
    .get(lessonId) as
    | {
        lesson_id: string;
        status: LessonStatus;
        completed_tasks_json: string;
        notes: string;
        time_spent_seconds: number;
        completed_at: string | null;
      }
    | undefined;

  const nextStatus = patch.status ?? existing?.status ?? 'not_started';
  const nextTasks =
    patch.completedTasks ??
    (existing ? (JSON.parse(existing.completed_tasks_json) as string[]) : []);
  const nextNotes = patch.notes ?? existing?.notes ?? '';
  const nextTime =
    patch.timeSpentSeconds ?? existing?.time_spent_seconds ?? 0;

  let nextCompletedAt = existing?.completed_at ?? null;
  if (nextStatus === 'completed' && !nextCompletedAt) {
    nextCompletedAt = new Date().toISOString();
  } else if (nextStatus !== 'completed') {
    nextCompletedAt = null;
  }

  db.prepare(
    `
    INSERT INTO progress (lesson_id, status, completed_tasks_json, notes, time_spent_seconds, completed_at)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(lesson_id) DO UPDATE SET
      status = excluded.status,
      completed_tasks_json = excluded.completed_tasks_json,
      notes = excluded.notes,
      time_spent_seconds = excluded.time_spent_seconds,
      completed_at = excluded.completed_at
  `
  ).run(
    lessonId,
    nextStatus,
    JSON.stringify(nextTasks),
    nextNotes,
    nextTime,
    nextCompletedAt
  );

  return {
    lessonId,
    status: nextStatus,
    completedTasks: nextTasks,
    notes: nextNotes,
    timeSpentSeconds: nextTime,
    completedAt: nextCompletedAt,
  };
}

export function calculateStreakDays(db: DatabaseSync): number {
  const rows = db
    .prepare(
      `SELECT completed_at FROM progress WHERE status = 'completed' AND completed_at IS NOT NULL ORDER BY completed_at DESC`
    )
    .all() as { completed_at: string }[];

  if (rows.length === 0) return 0;

  const uniqueDates = Array.from(
    new Set(rows.map((r) => r.completed_at.slice(0, 10)))
  ).sort((a, b) => (a > b ? -1 : 1));

  const todayStr = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);

  if (uniqueDates[0] !== todayStr && uniqueDates[0] !== yesterday) {
    return 0;
  }

  let streak = 1;
  for (let i = 1; i < uniqueDates.length; i++) {
    const prev = new Date(`${uniqueDates[i - 1]}T00:00:00Z`).getTime();
    const curr = new Date(`${uniqueDates[i]}T00:00:00Z`).getTime();
    if (prev - curr === 86400000) {
      streak++;
    } else {
      break;
    }
  }
  return streak;
}

export function getNextLessonNumber(db: DatabaseSync): number {
  const row = db
    .prepare('SELECT COALESCE(MAX(day_number), 0) AS max_day FROM lessons')
    .get() as { max_day: number };
  return row.max_day + 1;
}

export function listSearchTopics(db: DatabaseSync): SearchTopic[] {
  const rows = db
    .prepare('SELECT * FROM search_topics ORDER BY rowid ASC')
    .all() as {
    id: string;
    keyword: string;
    track: Track;
    enabled: number;
    last_searched_at: string | null;
  }[];

  return rows.map((r) => ({
    id: r.id,
    keyword: r.keyword,
    track: r.track,
    enabled: r.enabled === 1,
    lastSearchedAt: r.last_searched_at,
  }));
}

export function addSearchTopic(
  db: DatabaseSync,
  topic: Omit<SearchTopic, 'lastSearchedAt'>
): void {
  db.prepare(
    `INSERT INTO search_topics (id, keyword, track, enabled, last_searched_at) VALUES (?, ?, ?, ?, NULL)`
  ).run(topic.id, topic.keyword, topic.track, topic.enabled ? 1 : 0);
}

export function deleteSearchTopic(db: Database.Database, id: string): void {
  db.prepare('DELETE FROM search_topics WHERE id = ?').run(id);
}

export function listSearchLogs(
  db: Database.Database,
  limit = 30
): SearchLogItem[] {
  const rows = db
    .prepare('SELECT * FROM search_logs ORDER BY discovered_at DESC LIMIT ?')
    .all(limit) as {
    id: string;
    topic_id: string | null;
    track: Track;
    title: string;
    url: string;
    snippet: string;
    source_type: 'official_docs' | 'web_search' | 'curated';
    discovered_at: string;
  }[];

  return rows.map((r) => ({
    id: r.id,
    topicId: r.topic_id,
    track: r.track,
    title: r.title,
    url: r.url,
    snippet: r.snippet,
    sourceType: r.source_type,
    discoveredAt: r.discovered_at,
  }));
}

export function insertSearchLog(
  db: Database.Database,
  log: SearchLogItem
): void {
  db.prepare(
    `INSERT OR IGNORE INTO search_logs (id, topic_id, track, title, url, snippet, source_type, discovered_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    log.id,
    log.topicId,
    log.track,
    log.title,
    log.url,
    log.snippet,
    log.sourceType,
    log.discoveredAt
  );
}

export function getSetting(db: Database.Database, key: string): string | null {
  const row = db
    .prepare('SELECT value FROM app_settings WHERE key = ?')
    .get(key) as { value: string } | undefined;
  return row ? row.value : null;
}

export function setSetting(
  db: Database.Database,
  key: string,
  value: string
): void {
  db.prepare(
    `INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`
  ).run(key, value);
}
