import type { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import { getSetting, insertSearchLog, listSearchLogs, listSearchTopics } from '../db.ts';
import type { SearchLogItem, Track } from '../types.ts';

export interface DiscoveredSource {
  title: string;
  url: string;
  snippet: string;
  sourceType: 'official_docs' | 'web_search' | 'curated';
}

const TRACK_DEFAULT_QUERIES: Record<Track, string> = {
  content: 'Google Antigravity social media content ideation copywriting skills workflows',
  image: 'Google Antigravity generate_image visual design Instagram carousel thumbnails',
  video: 'Google Antigravity automate short video editing Reels TikTok ffmpeg MCP',
};

const OFFICIAL_FALLBACK_TOPICS: Record<Track, DiscoveredSource[]> = {
  content: [
    {
      title: 'Antigravity Skills — Build Reusable Content Workflows',
      url: 'https://antigravity.google/docs/skills/',
      snippet:
        'Package your content formulas, brand tone, and formatting rules into SKILL.md so the agent loads them automatically.',
      sourceType: 'official_docs',
    },
    {
      title: 'Google Antigravity for Marketers — Campaign & Workspace Integration',
      url: 'https://antigravity.google/use-cases/marketer/',
      snippet:
        'Connect Google Docs, Sheets, and Drive plugins to draft content calendars and review campaign plans with /plan.',
      sourceType: 'official_docs',
    },
  ],
  image: [
    {
      title: 'Antigravity Screenshots & Visual Artifact Annotation',
      url: 'https://antigravity.google/docs/ide/browser/',
      snippet:
        'Capture live HTML/CSS social graphics and annotate regions directly on image artifacts to iterate on layouts.',
      sourceType: 'official_docs',
    },
    {
      title: 'Google Antigravity Features — Artifacts & Media Generation',
      url: 'https://antigravity.google/docs/features/',
      snippet:
        'Use built-in image generation and interactive HTML previews to design clean, high-contrast social media visuals.',
      sourceType: 'official_docs',
    },
  ],
  video: [
    {
      title: 'Automate Content & Video Clipping Pipelines with Antigravity',
      url: 'https://medium.com/no-time/how-to-automate-content-creation-using-google-antigravity-ai-d26a3b215cc2',
      snippet:
        'Connect video clipping APIs and Airtable via MCP to turn long-form videos into ready-to-publish Reels and TikToks.',
      sourceType: 'curated',
    },
    {
      title: 'Antigravity MCP — Connect External Media & Publishing Tools',
      url: 'https://antigravity.google/docs/mcp/',
      snippet:
        'Configure Model Context Protocol servers to bridge Antigravity agents with external video, audio, and social tools.',
      sourceType: 'official_docs',
    },
  ],
};

export function resolveGeminiApiKey(db: DatabaseSync): string | null {
  const fromDb = getSetting(db, 'gemini_api_key');
  if (fromDb && fromDb.trim().length > 0) return fromDb.trim();
  const fromEnv = process.env.GEMINI_API_KEY;
  if (fromEnv && fromEnv.trim().length > 0) return fromEnv.trim();
  return null;
}

async function fetchOfficialLearningIndex(): Promise<DiscoveredSource[]> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch('https://antigravity.google/api/learning-index.json', {
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) return [];
    const data = (await res.json()) as Array<{
      title?: string;
      description?: string;
      url?: string;
      slug?: string;
    }>;

    if (!Array.isArray(data)) return [];
    return data
      .filter((item) => item.title && (item.url || item.slug))
      .slice(0, 6)
      .map((item) => ({
        title: item.title ?? 'Antigravity Documentation',
        url: item.url ?? `https://antigravity.google${item.slug ?? '/docs/'}`,
        snippet:
          item.description ?? 'Official Google Antigravity documentation page.',
        sourceType: 'official_docs' as const,
      }));
  } catch {
    return [];
  }
}

async function searchWithGeminiGrounding(
  apiKey: string,
  query: string
): Promise<DiscoveredSource[]> {
  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text: `Search for practical tutorials, official docs, or creator workflows about: "${query}". Summarize 3-4 actionable findings.`,
              },
            ],
          },
        ],
        tools: [{ google_search: {} }],
      }),
    });

    if (!res.ok) return [];
    const data = (await res.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
        groundingMetadata?: {
          groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
        };
      }>;
    };

    const candidate = data.candidates?.[0];
    const summaryText = candidate?.content?.parts?.[0]?.text ?? '';
    const chunks = candidate?.groundingMetadata?.groundingChunks ?? [];

    const sources: DiscoveredSource[] = [];
    for (const chunk of chunks) {
      if (chunk.web?.uri && chunk.web?.title) {
        sources.push({
          title: chunk.web.title,
          url: chunk.web.uri,
          snippet: summaryText.slice(0, 220) || chunk.web.title,
          sourceType: 'web_search',
        });
      }
    }

    return sources.slice(0, 5);
  } catch {
    return [];
  }
}

export async function searchOnlineForTrack(
  db: DatabaseSync,
  track: Track,
  customKeyword?: string
): Promise<SearchLogItem[]> {
  const topics = listSearchTopics(db).filter((t) => t.track === track && t.enabled);
  const query =
    customKeyword?.trim() ||
    topics[0]?.keyword ||
    TRACK_DEFAULT_QUERIES[track];

  const existingUrls = new Set(listSearchLogs(db, 100).map((l) => l.url));
  const discovered: DiscoveredSource[] = [];

  const apiKey = resolveGeminiApiKey(db);
  if (apiKey) {
    const geminiSources = await searchWithGeminiGrounding(apiKey, query);
    discovered.push(...geminiSources);
  }

  const officialDocs = await fetchOfficialLearningIndex();
  discovered.push(...officialDocs.slice(0, 2));

  if (discovered.length === 0) {
    discovered.push(...OFFICIAL_FALLBACK_TOPICS[track]);
  }

  const now = new Date().toISOString();
  const savedLogs: SearchLogItem[] = [];

  for (const item of discovered) {
    const log: SearchLogItem = {
      id: `log-${crypto.randomUUID().slice(0, 8)}`,
      topicId: topics[0]?.id ?? null,
      track,
      title: item.title,
      url: item.url,
      snippet: item.snippet,
      sourceType: item.sourceType,
      discoveredAt: now,
    };

    if (!existingUrls.has(item.url)) {
      insertSearchLog(db, log);
      existingUrls.add(item.url);
    }
    savedLogs.push(log);
  }

  if (topics[0]) {
    db.prepare('UPDATE search_topics SET last_searched_at = ? WHERE id = ?').run(
      now,
      topics[0].id
    );
  }

  return savedLogs;
}
