export type Track = 'content' | 'image' | 'video';
export type Platform = 'ig_threads' | 'tiktok_xhs' | 'all';
export type LessonStatus = 'not_started' | 'in_progress' | 'completed';

export interface LessonSource {
  title: string;
  url: string;
}

export interface MicroTask {
  id: string;
  label: string;
}

export interface LessonBlocks {
  concept: {
    durationMinutes: number;
    heading: string;
    body: string;
    keyTakeaways: string[];
  };
  practice: {
    durationMinutes: number;
    heading: string;
    explanation: string;
    promptTitle: string;
    promptTemplate: string;
    codeSnippetTitle?: string;
    codeSnippet?: string;
    tags: string[];
  };
  microTasks: {
    durationMinutes: number;
    heading: string;
    tasks: MicroTask[];
  };
}

export interface LessonRecord {
  id: string;
  dayNumber: number;
  track: Track;
  platform: Platform;
  title: string;
  summary: string;
  durationMinutes: number;
  blocks: LessonBlocks;
  sources: LessonSource[];
  isAiGenerated: boolean;
  createdAt: string;
}

export interface ProgressRecord {
  lessonId: string;
  status: LessonStatus;
  completedTasks: string[];
  notes: string;
  timeSpentSeconds: number;
  completedAt: string | null;
}

export interface LessonWithProgress extends LessonRecord {
  progress: ProgressRecord;
}

export interface SearchTopic {
  id: string;
  keyword: string;
  track: Track;
  enabled: boolean;
  lastSearchedAt: string | null;
}

export interface SearchLogItem {
  id: string;
  topicId: string | null;
  track: Track;
  title: string;
  url: string;
  snippet: string;
  sourceType: 'official_docs' | 'web_search' | 'curated';
  discoveredAt: string;
}

export interface DashboardData {
  todayLesson: LessonWithProgress | null;
  streakDays: number;
  completedCount: number;
  totalCount: number;
  totalMinutesLearned: number;
  trackStats: Record<Track, { completed: number; total: number }>;
  hasGeminiKey: boolean;
  schedulerEnabled: boolean;
  lastAutoSyncAt: string | null;
}
