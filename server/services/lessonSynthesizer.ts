import type { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import { getNextLessonNumber, insertLesson } from '../db.ts';
import type {
  LessonBlocks,
  LessonRecord,
  Platform,
  SearchLogItem,
  Track,
} from '../types.ts';
import { resolveGeminiApiKey } from './webSearcher.ts';

const TRACK_LABELS: Record<Track, string> = {
  content: '度 Content（文案與選題）',
  image: '整圖（AI 生圖與排版）',
  video: '剪片（短影音自動化）',
};

function sanitizeDuration(minutes: number): number {
  if (!Number.isFinite(minutes)) return 20;
  return Math.max(15, Math.min(30, Math.round(minutes)));
}

export function validateLessonBlocks(blocks: LessonBlocks): LessonBlocks {
  const cMin = Math.max(3, Math.min(10, blocks.concept?.durationMinutes ?? 5));
  const pMin = Math.max(5, Math.min(12, blocks.practice?.durationMinutes ?? 8));
  const mMin = Math.max(5, Math.min(12, blocks.microTasks?.durationMinutes ?? 7));

  return {
    concept: {
      durationMinutes: cMin,
      heading: blocks.concept?.heading || '概念速讀',
      body: blocks.concept?.body || '學習如何將 Antigravity 應用於日常 Social Media 工作流。',
      keyTakeaways:
        Array.isArray(blocks.concept?.keyTakeaways) &&
        blocks.concept.keyTakeaways.length > 0
          ? blocks.concept.keyTakeaways
          : ['善用 Workspace 與 Skills 保留品牌語氣。'],
    },
    practice: {
      durationMinutes: pMin,
      heading: blocks.practice?.heading || '實戰 Prompt 拆解',
      explanation:
        blocks.practice?.explanation || '直接複製以下 Prompt 到 Antigravity 執行：',
      promptTitle: blocks.practice?.promptTitle || '實戰指令範本',
      promptTemplate:
        blocks.practice?.promptTemplate ||
        '幫我根據目前資料夾的 brand-voice.md，為 IG Reels 度出 3 個選題與封面文案。',
      codeSnippetTitle: blocks.practice?.codeSnippetTitle,
      codeSnippet: blocks.practice?.codeSnippet,
      tags:
        Array.isArray(blocks.practice?.tags) && blocks.practice.tags.length > 0
          ? blocks.practice.tags
          : ['#Antigravity', '#SocialMedia'],
    },
    microTasks: {
      durationMinutes: mMin,
      heading: blocks.microTasks?.heading || '今日動手微任務',
      tasks:
        Array.isArray(blocks.microTasks?.tasks) &&
        blocks.microTasks.tasks.length > 0
          ? blocks.microTasks.tasks.map((t, idx) => ({
              id: t.id || `task-${idx + 1}`,
              label: t.label || '完成實戰練習並記錄心得',
            }))
          : [
              { id: 'task-1', label: '在 Antigravity 測試今日 Prompt 範本' },
              { id: 'task-2', label: '記下一個可套用到你帳號的靈感' },
            ],
    },
  };
}

function buildFallbackLesson(
  dayNumber: number,
  track: Track,
  sources: SearchLogItem[]
): LessonRecord {
  const primarySource = sources[0];
  const platform: Platform =
    track === 'image'
      ? 'ig_threads'
      : track === 'video'
        ? 'tiktok_xhs'
        : 'all';

  const templates: Record<Track, { title: string; summary: string; blocks: LessonBlocks }> = {
    content: {
      title: `Day ${dayNumber}：網上精選 — 用 Antigravity 打造每週選題自動流水線`,
      summary: `結合「${primarySource?.title ?? 'Antigravity 工作流'}」，用 20 分鐘學會將網上趨勢文章轉化成 IG / Threads / 小紅書貼文草稿。`,
      blocks: {
        concept: {
          durationMinutes: 5,
          heading: '概念速讀：把靈感來源變成結構化選題庫',
          body: `從網上最新教程（${primarySource?.title ?? 'Antigravity Docs'}）可見，高效創作者唔會每次由零開始度橋，而係用 Antigravity 將「輸入來源（文章/影片連結）→ 提取 3 個觀點 → 輸出多平台草稿」固定成一套 Workflow。`,
          keyTakeaways: [
            '同一份素材可以拆成：1 條 Threads 觀點短文 + 1 組 IG Carousel 大綱。',
            '將成功爆款例子存入 Workspace，Agent 寫出嚟嘅內容會更貼近你風格。',
          ],
        },
        practice: {
          durationMinutes: 8,
          heading: '實戰 Prompt：一魚多吃內容拆解器',
          explanation: '貼上任何一篇你覺得正嘅文章或影片重點，叫 Antigravity 幫你一鍵轉譯：',
          promptTitle: '多平台內容拆解 Prompt',
          promptTemplate: `我睇中咗呢個參考主題：「${primarySource?.title ?? 'AI 自動化內容工作流'}」。
請幫我根據我嘅受眾（IG / Threads / 小紅書用戶），產出：
1. 3 個吸引點擊嘅繁體中文標題 Hook
2. 1 條 100 字內 Threads 互動貼文
3. 1 份 5 頁 IG Carousel 大綱（每頁不超過 25 字）`,
          tags: ['#度Content', '#一魚多吃', '#Threads'],
        },
        microTasks: {
          durationMinutes: 7,
          heading: '今日動手微任務（7 分鐘）',
          tasks: [
            { id: `d${dayNumber}-t1`, label: '揀一篇你收藏已久嘅文章或影片連結' },
            { id: `d${dayNumber}-t2`, label: '用上面 Prompt 生成 3 個 Hook 同 1 條 Threads 草稿' },
          ],
        },
      },
    },
    image: {
      title: `Day ${dayNumber}：網上精選 — 用 Antigravity 視覺迭代技巧升級封面圖`,
      summary: `參考「${primarySource?.title ?? 'Antigravity Visual Artifacts'}」，學習用 20 分鐘生成並精修高點擊率社群視覺圖。`,
      blocks: {
        concept: {
          durationMinutes: 5,
          heading: '概念速讀：點解視覺迭代比一次生成更重要？',
          body: '整圖唔係一次過抽獎，而係透過「生成底圖 → 截圖檢視 → 局部微調指令」快速收斂。Antigravity 嘅 Artifact 預覽可以幫你清楚對比構圖留白同配色對比度。',
          keyTakeaways: [
            '封面圖字體背景必須有足夠對比度（深底淺字或淺底深字）。',
            '善用 3:4（小紅書/IG 豎圖）與 4:5（IG Carousel）規格。',
          ],
        },
        practice: {
          durationMinutes: 8,
          heading: '實戰 Prompt：極簡編輯室風格封面圖',
          explanation: '叫 Antigravity 用 generate_image 或 HTML 卡片生成今日視覺素材：',
          promptTitle: '高點擊視覺封面 Prompt',
          promptTemplate: `幫我用 generate_image 生成一張 3:4 小紅書 / IG 豎版封面底圖：
主題：「${primarySource?.title ?? '創作者效率工具'}」
構圖要求：暖米色質感背景，畫面下方 50% 放簡潔幾何與桌面道具攝影感元素，上方 50% 保持乾淨留白以便加標題，自然柔光，無任何文字。`,
          tags: ['#整圖', '#小紅書封面', '#IG視覺'],
        },
        microTasks: {
          durationMinutes: 7,
          heading: '今日動手微任務（7 分鐘）',
          tasks: [
            { id: `d${dayNumber}-t1`, label: '生成一張 3:4 留白封面底圖' },
            { id: `d${dayNumber}-t2`, label: '要求 Agent 調整一次光影或背景色並比較前後分別' },
          ],
        },
      },
    },
    video: {
      title: `Day ${dayNumber}：網上精選 — 用 Antigravity 設計短影音自動化剪輯流程`,
      summary: `從「${primarySource?.title ?? 'Antigravity Video Workflow'}」提取靈感，20 分鐘建立可重複使用嘅 Reels / TikTok 剪片輔助腳本。`,
      blocks: {
        concept: {
          durationMinutes: 5,
          heading: '概念速讀：將重複剪片工序交俾 Agent 處理',
          body: '短影音創作最耗時嘅部分係：整理素材、寫字幕 SRT、剪走靜音停頓、同埋為唔同平台改比例（9:16 豎屏）。Antigravity 可以幫你寫好自動化腳本或者串接剪輯工具，令你專注喺拍攝同創意本身。',
          keyTakeaways: [
            '用 Antigravity 產生 `.srt` 雙語或繁體中文字幕檔，直接匯入 CapCut / Premiere。',
            '透過標準化分鏡表，剪片時唔使再一邊聽一邊諗落咩字。',
          ],
        },
        practice: {
          durationMinutes: 8,
          heading: '實戰 Prompt：自動生成短片字幕與重點標記',
          explanation: '貼上你條片嘅逐字稿，叫 Antigravity 幫你拆出高留存節奏同畫面大字：',
          promptTitle: '短影音節奏與大字拆解 Prompt',
          promptTemplate: `以下係我一條 45 秒 Reels / TikTok 嘅口播逐字稿：
[貼上口播稿]
請幫我：
1. 標出頭 3 秒最吸引人嘅「開頭 Hook 畫面大字」（6 字內）
2. 每 4-5 秒切一段，建議該段應該用「真人出鏡」定「B-roll / 螢幕錄影」
3. 幫我生成可直接匯入剪片軟件嘅繁體中文字幕分段。`,
          tags: ['#剪片', '#Reels', '#TikTok工作流'],
        },
        microTasks: {
          durationMinutes: 7,
          heading: '今日動手微任務（7 分鐘）',
          tasks: [
            { id: `d${dayNumber}-t1`, label: '用一段 30 秒口播稿測試上面嘅拆解 Prompt' },
            { id: `d${dayNumber}-t2`, label: '記低 2 個可以加 B-roll 嘅轉場位' },
          ],
        },
      },
    },
  };

  const chosen = templates[track];
  return {
    id: `day-${dayNumber}-${track}-${crypto.randomUUID().slice(0, 6)}`,
    dayNumber,
    track,
    platform,
    title: chosen.title,
    summary: chosen.summary,
    durationMinutes: 20,
    blocks: validateLessonBlocks(chosen.blocks),
    sources:
      sources.length > 0
        ? sources.slice(0, 3).map((s) => ({ title: s.title, url: s.url }))
        : [
            {
              title: 'Google Antigravity Docs',
              url: 'https://antigravity.google/docs/',
            },
          ],
    isAiGenerated: false,
    createdAt: new Date().toISOString(),
  };
}

export async function synthesizeLessonFromSources(
  db: DatabaseSync,
  track: Track,
  sources: SearchLogItem[]
): Promise<LessonRecord> {
  const dayNumber = getNextLessonNumber(db);
  const apiKey = resolveGeminiApiKey(db);

  if (!apiKey) {
    const fallback = buildFallbackLesson(dayNumber, track, sources);
    insertLesson(db, fallback);
    return fallback;
  }

  try {
    const sourceContext = sources
      .slice(0, 4)
      .map((s, idx) => `${idx + 1}. ${s.title} (${s.url})\n摘要: ${s.snippet}`)
      .join('\n\n');

    const prompt = `你是一位專為香港及繁體中文 Social Media 創作者（經營 IG / Threads / TikTok / 小紅書）設計課程的 Google Antigravity 導師。
請根據以下剛從網上搜尋到的資料，設計一堂 **15 至 30 分鐘** 的每日微學習課程，主題方向為：**${TRACK_LABELS[track]}**。

網上搜尋資料：
${sourceContext}

要求：
1. 全程使用自然親切的繁體中文（可適度保留英文專有名詞如 Skill, MCP, Prompt, Workflow, Artifact, Reels, Carousel）。
2. 嚴格回傳 JSON 格式（不要包含 markdown code fence），符合以下結構：
{
  "title": "Day ${dayNumber}：...",
  "summary": "一句話講清楚今日 15-30 分鐘會學到咩實戰技巧",
  "platform": "ig_threads" | "tiktok_xhs" | "all",
  "durationMinutes": 20,
  "blocks": {
    "concept": {
      "durationMinutes": 5,
      "heading": "概念速讀：...",
      "body": "100-180字白話講解",
      "keyTakeaways": ["重點1", "重點2"]
    },
    "practice": {
      "durationMinutes": 10,
      "heading": "實戰 Prompt / Skill 拆解：...",
      "explanation": "點樣喺 Antigravity 用呢個指令",
      "promptTitle": "指令名稱",
      "promptTemplate": "可直接複製貼入 Antigravity 嘅完整 Prompt",
      "tags": ["#標籤1", "#標籤2"]
    },
    "microTasks": {
      "durationMinutes": 5,
      "heading": "今日動手微任務",
      "tasks": [
        { "id": "t1", "label": "具體可執行步驟 1" },
        { "id": "t2", "label": "具體可執行步驟 2" }
      ]
    }
  }
}`;

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
    const apiRes = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json' },
      }),
    });

    if (!apiRes.ok) {
      throw new Error(`Gemini API HTTP ${apiRes.status}`);
    }

    const apiJson = (await apiRes.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = apiJson.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? '';
    const parsed = JSON.parse(rawText) as {
      title: string;
      summary: string;
      platform?: Platform;
      durationMinutes?: number;
      blocks: LessonBlocks;
    };

    const validatedBlocks = validateLessonBlocks(parsed.blocks);
    const totalMin = sanitizeDuration(
      parsed.durationMinutes ??
        validatedBlocks.concept.durationMinutes +
          validatedBlocks.practice.durationMinutes +
          validatedBlocks.microTasks.durationMinutes
    );

    const record: LessonRecord = {
      id: `day-${dayNumber}-${track}-${crypto.randomUUID().slice(0, 6)}`,
      dayNumber,
      track,
      platform:
        parsed.platform === 'ig_threads' ||
        parsed.platform === 'tiktok_xhs' ||
        parsed.platform === 'all'
          ? parsed.platform
          : 'all',
      title: parsed.title || `Day ${dayNumber}：Antigravity 實戰新課`,
      summary: parsed.summary || '每日 15–30 分鐘 Social Media 工作流實戰。',
      durationMinutes: totalMin,
      blocks: validatedBlocks,
      sources: sources.slice(0, 3).map((s) => ({ title: s.title, url: s.url })),
      isAiGenerated: true,
      createdAt: new Date().toISOString(),
    };

    insertLesson(db, record);
    return record;
  } catch {
    const fallback = buildFallbackLesson(dayNumber, track, sources);
    insertLesson(db, fallback);
    return fallback;
  }
}
