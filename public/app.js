const TRACK_META = {
  content: { label: '度 Content', className: 'badge-content' },
  image: { label: '整圖視覺', className: 'badge-image' },
  video: { label: '剪片自動化', className: 'badge-video' },
};

const PLATFORM_LABEL = {
  ig_threads: 'IG / Threads',
  tiktok_xhs: 'TikTok / 小紅書',
  all: '全平台適用',
};

const state = {
  activeTab: 'today',
  trackFilter: 'all',
  dashboard: null,
  lessons: [],
  selectedLesson: null,
  logs: [],
  topics: [],
  loading: true,
  settingsOpen: false,
  statusMessage: '',
  generatingTrack: null,
  timerRunning: false,
  secondsLeft: 0,
  elapsedSeconds: 0,
  timerInterval: null,
};

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const STORAGE_KEY = 'agy_creator_lab_v1';
let useStandaloneMode = false;

function getLocalStore() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw) return JSON.parse(raw);
  return null;
}

function saveLocalStore(store) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
}

async function ensureLocalStore() {
  let store = getLocalStore();
  if (store) return store;
  const starter = await fetch('./starter-lessons.json').then((r) => r.json());
  store = {
    lessons: starter,
    logs: [
      {
        id: 'seed-log-1',
        track: 'content',
        title: 'Use case: Why marketers choose Google Antigravity',
        url: 'https://antigravity.google/use-cases/marketer/',
        snippet: 'Build custom skills, run workflows in parallel, install Google Workspace plugins, and steer campaign artifacts.',
        sourceType: 'official_docs',
        discoveredAt: new Date().toISOString(),
      },
    ],
    topics: [
      { id: 't1', keyword: 'Google Antigravity social media content workflow', track: 'content' },
      { id: 't2', keyword: 'Google Antigravity generate_image carousel', track: 'image' },
      { id: 't3', keyword: 'Google Antigravity automate video reels shorts', track: 'video' },
    ],
    geminiApiKey: '',
    schedulerEnabled: true,
  };
  saveLocalStore(store);
  return store;
}

function calcLocalStreak(lessons) {
  const dates = Array.from(
    new Set(
      lessons
        .filter((l) => l.progress?.status === 'completed' && l.progress?.completedAt)
        .map((l) => l.progress.completedAt.slice(0, 10))
    )
  ).sort((a, b) => (a > b ? -1 : 1));
  if (!dates.length) return 0;
  const today = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  if (dates[0] !== today && dates[0] !== yesterday) return 0;
  let streak = 1;
  for (let i = 1; i < dates.length; i++) {
    const diff = new Date(`${dates[i - 1]}T00:00:00Z`) - new Date(`${dates[i]}T00:00:00Z`);
    if (diff === 86400000) streak++;
    else break;
  }
  return streak;
}

async function generateStandaloneLesson(store, track) {
  const dayNumber = Math.max(0, ...store.lessons.map((l) => l.dayNumber)) + 1;
  const apiKey = store.geminiApiKey?.trim();
  const trackLabels = { content: '度 Content', image: '整圖視覺', video: '剪片自動化' };

  if (apiKey) {
    try {
      const searchRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: `Search for practical Google Antigravity tutorials for ${trackLabels[track]} on Instagram, Threads, TikTok, or Xiaohongshu.` }] }],
            tools: [{ google_search: {} }],
          }),
        }
      );
      const searchJson = await searchRes.json();
      const chunks = searchJson.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const sources = chunks
        .filter((c) => c.web?.uri && c.web?.title)
        .slice(0, 3)
        .map((c) => ({ title: c.web.title, url: c.web.uri }));

      for (const s of sources) {
        if (!store.logs.some((l) => l.url === s.url)) {
          store.logs.unshift({
            id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            track,
            title: s.title,
            url: s.url,
            snippet: searchJson.candidates?.[0]?.content?.parts?.[0]?.text?.slice(0, 180) || s.title,
            sourceType: 'web_search',
            discoveredAt: new Date().toISOString(),
          });
        }
      }

      const genRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{
              parts: [{
                text: `你是繁體中文 Social Media 導師，請設計一堂 Day ${dayNumber}、15-30 分鐘、主題為「${trackLabels[track]}」嘅 Google Antigravity 課程。嚴格回傳 JSON：{"title":"Day ${dayNumber}：...","summary":"...","platform":"all","durationMinutes":20,"blocks":{"concept":{"durationMinutes":5,"heading":"概念速讀：...","body":"...","keyTakeaways":["...","..."]},"practice":{"durationMinutes":10,"heading":"實戰 Prompt：...","explanation":"...","promptTitle":"...","promptTemplate":"...","tags":["#Antigravity"]},"microTasks":{"durationMinutes":5,"heading":"今日動手微任務","tasks":[{"id":"t1","label":"..."},{"id":"t2","label":"..."}]}}}`
              }]
            }],
            generationConfig: { responseMimeType: 'application/json' },
          }),
        }
      );
      const genJson = await genRes.json();
      const parsed = JSON.parse(genJson.candidates?.[0]?.content?.parts?.[0]?.text ?? '{}');
      if (parsed.title && parsed.blocks) {
        const lesson = {
          id: `day-${dayNumber}-${track}-${Date.now()}`,
          dayNumber,
          track,
          platform: parsed.platform || 'all',
          title: parsed.title,
          summary: parsed.summary || '每日 15–30 分鐘實戰微學習。',
          durationMinutes: Math.max(15, Math.min(30, parsed.durationMinutes || 20)),
          blocks: parsed.blocks,
          sources: sources.length ? sources : [{ title: 'Google Antigravity Docs', url: 'https://antigravity.google/docs/' }],
          isAiGenerated: true,
          createdAt: new Date().toISOString(),
          progress: { lessonId: '', status: 'not_started', completedTasks: [], notes: '', timeSpentSeconds: 0, completedAt: null },
        };
        lesson.progress.lessonId = lesson.id;
        store.lessons.push(lesson);
        saveLocalStore(store);
        return { lesson, discoveredSources: sources };
      }
    } catch {
      // Fall through to offline fallback
    }
  }

  const fallbackLesson = {
    id: `day-${dayNumber}-${track}-${Date.now()}`,
    dayNumber,
    track,
    platform: 'all',
    title: `Day ${dayNumber}：${trackLabels[track]} — Antigravity 每日實戰練習`,
    summary: '用 20 分鐘將網上工作流轉化成可重複使用嘅 IG / Threads / 小紅書創作流程。',
    durationMinutes: 20,
    blocks: {
      concept: {
        durationMinutes: 5,
        heading: '概念速讀：建立可重複使用嘅工作流',
        body: '將每次重複做嘅選題、出圖或剪片步驟寫成 Prompt 範本或 Skill，係節省創作時間嘅關鍵。',
        keyTakeaways: ['設定好 GEMINI_API_KEY 後可啟用即時網上搜尋生成。', '把好用的 Prompt 存入 Workspace。'],
      },
      practice: {
        durationMinutes: 8,
        heading: '實戰 Prompt 拆解',
        explanation: '複製以下指令到 Antigravity 執行：',
        promptTitle: `${trackLabels[track]} 實戰指令`,
        promptTemplate: `幫我針對「${trackLabels[track]}」設計一套適合 IG / 小紅書創作者嘅 Antigravity Workflow，並列出 3 個即時可用嘅執行步驟。`,
        tags: ['#Antigravity', '#SocialMedia'],
      },
      microTasks: {
        durationMinutes: 7,
        heading: '今日動手微任務',
        tasks: [
          { id: `d${dayNumber}-t1`, label: '複製上面 Prompt 並喺 Antigravity 實測一次' },
          { id: `d${dayNumber}-t2`, label: '喺右邊筆記欄記低測試結果' },
        ],
      },
    },
    sources: [{ title: 'Google Antigravity Docs', url: 'https://antigravity.google/docs/' }],
    isAiGenerated: false,
    createdAt: new Date().toISOString(),
    progress: { lessonId: '', status: 'not_started', completedTasks: [], notes: '', timeSpentSeconds: 0, completedAt: null },
  };
  fallbackLesson.progress.lessonId = fallbackLesson.id;
  store.lessons.push(fallbackLesson);
  saveLocalStore(store);
  return { lesson: fallbackLesson, discoveredSources: [] };
}

async function standaloneApi(path, options) {
  const store = await ensureLocalStore();
  const method = options?.method || 'GET';
  const body = options?.body ? JSON.parse(options.body) : {};

  if (path === '/api/dashboard') {
    const completed = store.lessons.filter((l) => l.progress?.status === 'completed');
    const todayLesson = store.lessons.find((l) => l.progress?.status !== 'completed') || store.lessons[store.lessons.length - 1] || null;
    return {
      todayLesson,
      streakDays: calcLocalStreak(store.lessons),
      completedCount: completed.length,
      totalCount: store.lessons.length,
      hasGeminiKey: Boolean(store.geminiApiKey?.trim()),
      schedulerEnabled: store.schedulerEnabled !== false,
    };
  }
  if (path === '/api/lessons') return store.lessons;
  if (path === '/api/discover/logs') return store.logs;
  if (path === '/api/topics' && method === 'GET') return store.topics;
  if (path === '/api/topics' && method === 'POST') {
    const t = { id: `t-${Date.now()}`, keyword: body.keyword, track: body.track || 'content' };
    store.topics.push(t);
    saveLocalStore(store);
    return t;
  }
  if (path.startsWith('/api/topics/') && method === 'DELETE') {
    const id = decodeURIComponent(path.split('/').pop());
    store.topics = store.topics.filter((t) => t.id !== id);
    saveLocalStore(store);
    return null;
  }
  if (path === '/api/settings' && method === 'POST') {
    if (typeof body.geminiApiKey === 'string') store.geminiApiKey = body.geminiApiKey.trim();
    if (typeof body.schedulerEnabled === 'boolean') store.schedulerEnabled = body.schedulerEnabled;
    saveLocalStore(store);
    return { hasGeminiKey: Boolean(store.geminiApiKey), schedulerEnabled: store.schedulerEnabled };
  }
  if (path === '/api/discover/refresh' && method === 'POST') {
    return generateStandaloneLesson(store, body.track || 'content');
  }
  const progMatch = path.match(/^\/api\/lessons\/([^/]+)\/progress$/);
  if (progMatch && method === 'POST') {
    const id = decodeURIComponent(progMatch[1]);
    const lesson = store.lessons.find((l) => l.id === id);
    if (lesson) {
      lesson.progress = {
        ...lesson.progress,
        ...body,
        completedAt: body.status === 'completed' ? (lesson.progress?.completedAt || new Date().toISOString()) : null,
      };
      saveLocalStore(store);
      return lesson.progress;
    }
  }
  return null;
}

async function api(path, options) {
  if (useStandaloneMode) {
    return standaloneApi(path, options);
  }
  try {
    const res = await fetch(path, options);
    if (!res.ok) {
      if (res.status === 404 || res.status === 405) {
        useStandaloneMode = true;
        return standaloneApi(path, options);
      }
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.status === 204 ? null : res.json();
  } catch {
    useStandaloneMode = true;
    return standaloneApi(path, options);
  }
}

function selectLesson(lesson) {
  stopTimer();
  state.selectedLesson = lesson;
  if (lesson) {
    state.secondsLeft = lesson.durationMinutes * 60;
    state.elapsedSeconds = lesson.progress?.timeSpentSeconds ?? 0;
  }
}

function stopTimer() {
  state.timerRunning = false;
  if (state.timerInterval) {
    clearInterval(state.timerInterval);
    state.timerInterval = null;
  }
}

function toggleTimer() {
  if (state.timerRunning) {
    stopTimer();
    render();
    return;
  }
  state.timerRunning = true;
  state.timerInterval = setInterval(() => {
    if (state.secondsLeft > 0) state.secondsLeft--;
    state.elapsedSeconds++;
    const display = document.getElementById('focus-timer-display');
    if (display) display.textContent = formatTimer(state.secondsLeft);
  }, 1000);
  render();
}

function formatTimer(totalSecs) {
  const m = Math.floor(totalSecs / 60);
  const s = totalSecs % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

async function loadAll(keepLessonId) {
  const [dashboard, lessons, logs, topics] = await Promise.all([
    api('/api/dashboard'),
    api('/api/lessons'),
    api('/api/discover/logs'),
    api('/api/topics'),
  ]);
  state.dashboard = dashboard;
  state.lessons = lessons;
  state.logs = logs;
  state.topics = topics;
  state.loading = false;

  const targetId = keepLessonId ?? state.selectedLesson?.id ?? dashboard.todayLesson?.id;
  const found = lessons.find((l) => l.id === targetId) || dashboard.todayLesson || lessons[0] || null;

  if (!state.selectedLesson || state.selectedLesson.id !== found?.id) {
    selectLesson(found);
  } else {
    state.selectedLesson = found;
  }
  render();
}

function renderTopbar() {
  const d = state.dashboard;
  return `
    <header class="topbar">
      <div class="topbar-inner">
        <div class="brand">
          <div class="brand-mark">A</div>
          <div>
            <p class="brand-title">Antigravity 創作者每日實驗室</p>
            <p class="brand-sub">每日 15–30 分鐘 · IG / Threads / TikTok / 小紅書</p>
          </div>
        </div>

        <nav class="nav-tabs" aria-label="主導覽">
          <button type="button" id="nav-today" class="nav-tab ${state.activeTab === 'today' ? 'active' : ''}" data-tab="today">今日學習室</button>
          <button type="button" id="nav-curriculum" class="nav-tab ${state.activeTab === 'curriculum' ? 'active' : ''}" data-tab="curriculum">主題路線圖</button>
          <button type="button" id="nav-radar" class="nav-tab ${state.activeTab === 'radar' ? 'active' : ''}" data-tab="radar">靈感雷達</button>
        </nav>

        <div class="topbar-stats">
          <span class="streak-chip">${d?.streakDays ?? 0} 天連續 · ${d?.completedCount ?? 0}/${d?.totalCount ?? 0} 堂</span>
          <button type="button" id="open-settings-btn" class="icon-btn">設定</button>
        </div>
      </div>
    </header>
  `;
}

function renderTodayStudio() {
  const lesson = state.selectedLesson;
  if (!lesson) {
    return `<div class="card"><h2>暫時未有課程</h2><p style="color:var(--text-muted)">請前往「靈感雷達」一鍵搜尋網上最新 Antigravity 教學並生成今日課堂。</p></div>`;
  }

  const meta = TRACK_META[lesson.track];
  const completedTasks = lesson.progress?.completedTasks ?? [];
  const isCompleted = lesson.progress?.status === 'completed';

  return `
    <div class="studio-grid">
      <div>
        <div class="card">
          <div class="lesson-header-meta">
            <span class="badge ${meta.className}">${meta.label}</span>
            <span class="badge badge-neutral">${PLATFORM_LABEL[lesson.platform] ?? '全平台'}</span>
            <span class="badge badge-neutral">${lesson.durationMinutes} 分鐘</span>
            ${lesson.isAiGenerated ? '<span class="badge badge-content">AI 自動搜尋生成</span>' : ''}
          </div>
          <h1 class="lesson-title">${escapeHtml(lesson.title)}</h1>
          <p class="lesson-summary">${escapeHtml(lesson.summary)}</p>
        </div>

        <div class="blocks-stack">
          <section class="block-card">
            <div class="block-head">
              <span class="block-step">Step 1 · 概念速讀</span>
              <span class="block-duration">約 ${lesson.blocks.concept.durationMinutes} 分鐘</span>
            </div>
            <h2 class="block-heading">${escapeHtml(lesson.blocks.concept.heading)}</h2>
            <p style="margin:0">${escapeHtml(lesson.blocks.concept.body)}</p>
            <ul class="takeaways-list">
              ${lesson.blocks.concept.keyTakeaways.map((t) => `<li><span>✓</span><span>${escapeHtml(t)}</span></li>`).join('')}
            </ul>
          </section>

          <section class="block-card">
            <div class="block-head">
              <span class="block-step">Step 2 · 實戰 Prompt / Skill 拆解</span>
              <span class="block-duration">約 ${lesson.blocks.practice.durationMinutes} 分鐘</span>
            </div>
            <h2 class="block-heading">${escapeHtml(lesson.blocks.practice.heading)}</h2>
            <p style="margin:0;color:var(--text-muted)">${escapeHtml(lesson.blocks.practice.explanation)}</p>

            <div class="prompt-box">
              <div class="prompt-box-header">
                <span>${escapeHtml(lesson.blocks.practice.promptTitle)}</span>
                <button type="button" id="copy-prompt-btn" class="copy-btn">複製 Prompt</button>
              </div>
              <pre class="prompt-pre">${escapeHtml(lesson.blocks.practice.promptTemplate)}</pre>
            </div>

            <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:12px;">
              ${lesson.blocks.practice.tags.map((tag) => `<span class="badge badge-neutral">${escapeHtml(tag)}</span>`).join('')}
            </div>
          </section>

          <section class="block-card">
            <div class="block-head">
              <span class="block-step">Step 3 · 今日動手微任務</span>
              <span class="block-duration">約 ${lesson.blocks.microTasks.durationMinutes} 分鐘</span>
            </div>
            <h2 class="block-heading">${escapeHtml(lesson.blocks.microTasks.heading)}</h2>
            <div class="checklist">
              ${lesson.blocks.microTasks.tasks
                .map((task) => {
                  const checked = completedTasks.includes(task.id);
                  return `
                    <label class="check-item ${checked ? 'checked' : ''}">
                      <input type="checkbox" data-task-id="${escapeHtml(task.id)}" ${checked ? 'checked' : ''} />
                      <span>${escapeHtml(task.label)}</span>
                    </label>
                  `;
                })
                .join('')}
            </div>

            ${
              lesson.sources?.length
                ? `<div style="margin-top:18px;font-size:13px;">
                    <strong style="color:var(--text-muted)">參考資料來源：</strong>
                    <div style="display:flex;flex-wrap:wrap;gap:12px;margin-top:6px;">
                      ${lesson.sources.map((s) => `<a href="${escapeHtml(s.url)}" target="_blank" rel="noreferrer">${escapeHtml(s.title)} ↗</a>`).join('')}
                    </div>
                  </div>`
                : ''
            }
          </section>
        </div>
      </div>

      <aside class="sticky-rail">
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong style="font-size:14px;">專注計時器</strong>
            <span style="font-size:12px;color:var(--text-muted);">目標 ${lesson.durationMinutes} 分鐘</span>
          </div>
          <div class="timer-display" id="focus-timer-display">${formatTimer(state.secondsLeft)}</div>
          <div class="timer-controls">
            <button type="button" id="timer-toggle-btn" class="btn-primary">${state.timerRunning ? '暫停' : '開始學習'}</button>
            <button type="button" id="timer-reset-btn" class="btn-secondary">重設</button>
          </div>
        </div>

        <div class="card">
          <strong style="font-size:14px;display:block;margin-bottom:8px;">實作心得 / 靈感筆記</strong>
          <textarea id="lesson-notes-input" class="notes-textarea" placeholder="記低今日試完 Prompt 嘅效果、或者想改進嘅地方...">${escapeHtml(lesson.progress?.notes ?? '')}</textarea>
          <div style="display:flex;gap:8px;margin-top:10px;flex-direction:column;">
            <button type="button" id="save-notes-btn" class="btn-secondary">儲存筆記</button>
            <button type="button" id="complete-lesson-btn" class="btn-primary" style="background:${isCompleted ? 'var(--text-ink)' : 'var(--accent-sage)'}">
              ${isCompleted ? '已完成今日打卡（點擊取消）' : '完成今日學習打卡'}
            </button>
          </div>
        </div>
      </aside>
    </div>
  `;
}

function renderCurriculum() {
  const filters = [
    { key: 'all', label: '全部課程' },
    { key: 'content', label: '度 Content' },
    { key: 'image', label: '整圖視覺' },
    { key: 'video', label: '剪片自動化' },
  ];

  const visible =
    state.trackFilter === 'all'
      ? state.lessons
      : state.lessons.filter((l) => l.track === state.trackFilter);

  return `
    <div>
      <div class="filter-row">
        <div>
          <h1 style="margin:0;font-size:22px;">三大主題學習路線圖</h1>
          <p style="margin:4px 0 0;color:var(--text-muted);font-size:14px;">每堂課設計為 15–30 分鐘，隨時揀你想練習嘅方向進入工作室。</p>
        </div>
        <div class="filter-pills">
          ${filters
            .map(
              (f) => `<button type="button" class="filter-pill ${state.trackFilter === f.key ? 'active' : ''}" data-filter="${f.key}">${f.label}</button>`
            )
            .join('')}
        </div>
      </div>

      <div class="lessons-grid">
        ${visible
          .map((l) => {
            const meta = TRACK_META[l.track];
            const isDone = l.progress?.status === 'completed';
            return `
              <article class="lesson-card" data-open-lesson="${escapeHtml(l.id)}">
                <div>
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;gap:8px;">
                    <span class="badge ${meta.className}">${meta.label}</span>
                    <span style="font-size:12px;color:${isDone ? 'var(--accent-sage)' : 'var(--text-muted)'};font-weight:${isDone ? 600 : 400};">
                      ${isDone ? '✓ 已完成' : `${l.durationMinutes} min`}
                    </span>
                  </div>
                  <h3 style="margin:0 0 8px;font-size:16px;line-height:1.4;">${escapeHtml(l.title)}</h3>
                  <p style="margin:0;font-size:13.5px;color:var(--text-muted);">${escapeHtml(l.summary)}</p>
                </div>
                <div style="display:flex;justify-content:space-between;align-items:center;font-size:12.5px;color:var(--text-subtle);padding-top:10px;border-top:1px solid var(--border-hairline);">
                  <span>${l.isAiGenerated ? '網上自動生成' : '精選課綱'}</span>
                  <span style="color:var(--accent-sage);font-weight:600;">開始上課 →</span>
                </div>
              </article>
            `;
          })
          .join('')}
      </div>
    </div>
  `;
}

function renderRadar() {
  const hasKey = state.dashboard?.hasGeminiKey;
  const actions = [
    { track: 'content', title: '度 Content 靈感', desc: '搜尋最新文案、Threads/IG 選題與 Skill 寫法' },
    { track: 'image', title: '整圖視覺靈感', desc: '搜尋 generate_image、Carousel 排版與封面技巧' },
    { track: 'video', title: '剪片自動化靈感', desc: '搜尋 Reels/TikTok 腳本、FFmpeg 與 MCP 串接流程' },
  ];

  return `
    <div>
      <div class="card" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:16px;">
        <div>
          <h1 style="margin:0 0 6px;font-size:22px;">網上靈感雷達 &amp; 自動課程生成</h1>
          <p style="margin:0;color:var(--text-muted);font-size:14px;">系統每日早上 08:00 自動搜尋最新 Antigravity 工作流；你亦可以隨時按下面按鈕，即時生成一堂 15–30 分鐘新課。</p>
        </div>
        <div style="display:flex;align-items:center;gap:10px;">
          <span class="badge ${hasKey ? 'badge-content' : 'badge-neutral'}">${hasKey ? '已啟用 Gemini 即時搜尋引擎' : '保底模式（未設 GEMINI_API_KEY）'}</span>
          <button type="button" id="radar-settings-btn" class="btn-secondary">設定 API Key</button>
        </div>
      </div>

      ${state.statusMessage ? `<div class="card" style="margin-top:16px;background:var(--accent-sage-soft);padding:14px 18px;">${escapeHtml(state.statusMessage)}</div>` : ''}

      <div class="radar-actions">
        ${actions
          .map(
            (a) => `
            <div class="radar-action-card">
              <strong style="font-size:15px;">${a.title}</strong>
              <p style="margin:0;font-size:13px;color:var(--text-muted);flex:1;">${a.desc}</p>
              <button type="button" class="btn-primary" data-generate-track="${a.track}" ${state.generatingTrack ? 'disabled' : ''}>
                ${state.generatingTrack === a.track ? '搜尋生成中...' : 'Search 並生成新課'}
              </button>
            </div>
          `
          )
          .join('')}
      </div>

      <div class="studio-grid">
        <div class="card">
          <h2 style="margin:0 0 14px;font-size:17px;">最近從網上搜尋到的來源 (${state.logs.length})</h2>
          <div class="source-list">
            ${state.logs
              .map(
                (log) => `
                <div class="source-item">
                  <div style="display:flex;justify-content:space-between;gap:8px;margin-bottom:4px;">
                    <a href="${escapeHtml(log.url)}" target="_blank" rel="noreferrer" style="font-weight:600;font-size:14.5px;">${escapeHtml(log.title)} ↗</a>
                    <span class="badge badge-neutral">${log.sourceType === 'official_docs' ? '官方文件' : log.sourceType === 'web_search' ? '網上搜尋' : '精選來源'}</span>
                  </div>
                  <p style="margin:0;font-size:13px;color:var(--text-muted);">${escapeHtml(log.snippet)}</p>
                </div>
              `
              )
              .join('')}
          </div>
        </div>

        <div class="card">
          <h2 style="margin:0 0 12px;font-size:17px;">自訂追蹤關鍵字</h2>
          <form id="add-topic-form" style="display:flex;flex-direction:column;gap:8px;">
            <input id="new-topic-input" type="text" class="input-field" placeholder="例如：Antigravity 小紅書封面 workflow" />
            <div style="display:flex;gap:8px;">
              <select id="new-topic-track" class="input-field">
                <option value="content">度 Content</option>
                <option value="image">整圖視覺</option>
                <option value="video">剪片自動化</option>
              </select>
              <button type="submit" class="btn-primary" style="flex:none;">新增</button>
            </div>
          </form>
          <div style="display:flex;flex-direction:column;gap:8px;margin-top:16px;">
            ${state.topics
              .map(
                (t) => `
                <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 10px;border-radius:8px;background:var(--bg-paper);border:1px solid var(--border-hairline);font-size:13px;gap:8px;">
                  <span>${escapeHtml(t.keyword)}</span>
                  <button type="button" data-delete-topic="${escapeHtml(t.id)}" style="border:none;background:transparent;color:var(--text-subtle);cursor:pointer;">✕</button>
                </div>
              `
              )
              .join('')}
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderSettingsModal() {
  if (!state.settingsOpen) return '';
  return `
    <div class="modal-backdrop" id="modal-backdrop">
      <div class="modal-panel">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
          <h2 style="margin:0;font-size:18px;">自動搜尋與 AI 設定</h2>
          <button type="button" id="close-settings-btn" class="icon-btn">✕</button>
        </div>
        <form id="settings-form" style="display:flex;flex-direction:column;gap:14px;">
          <div>
            <label for="gemini-key-input" style="display:block;font-size:13.5px;font-weight:600;margin-bottom:6px;">
              GEMINI_API_KEY（選填，用於即時網上搜尋與 AI 課程生成）
            </label>
            <input id="gemini-key-input" type="password" class="input-field" placeholder="${state.dashboard?.hasGeminiKey ? '已設定（輸入新 Key 可覆蓋）' : '貼上由 Google AI Studio 取得嘅 API Key'}" />
            <p style="margin:6px 0 0;font-size:12px;color:var(--text-muted);">
              可於 <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">Google AI Studio</a> 免費申請。未設定時仍可使用預載課綱與官方文件保底模式。
            </p>
          </div>
          <label style="display:flex;align-items:center;gap:8px;font-size:13.5px;cursor:pointer;">
            <input id="scheduler-checkbox" type="checkbox" ${state.dashboard?.schedulerEnabled !== false ? 'checked' : ''} />
            啟用每日早上 08:00 自動上網搜尋並新增一堂課
          </label>
          <button type="submit" class="btn-primary">儲存設定</button>
        </form>
      </div>
    </div>
  `;
}

function bindEvents() {
  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeTab = btn.dataset.tab;
      render();
    });
  });

  document.getElementById('open-settings-btn')?.addEventListener('click', () => {
    state.settingsOpen = true;
    render();
  });
  document.getElementById('radar-settings-btn')?.addEventListener('click', () => {
    state.settingsOpen = true;
    render();
  });
  document.getElementById('close-settings-btn')?.addEventListener('click', () => {
    state.settingsOpen = false;
    render();
  });
  document.getElementById('modal-backdrop')?.addEventListener('click', (e) => {
    if (e.target.id === 'modal-backdrop') {
      state.settingsOpen = false;
      render();
    }
  });

  document.getElementById('settings-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const keyVal = document.getElementById('gemini-key-input').value.trim();
    const sched = document.getElementById('scheduler-checkbox').checked;
    await api('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        geminiApiKey: keyVal || undefined,
        schedulerEnabled: sched,
      }),
    });
    state.settingsOpen = false;
    await loadAll(state.selectedLesson?.id);
  });

  // Today studio events
  document.getElementById('timer-toggle-btn')?.addEventListener('click', toggleTimer);
  document.getElementById('timer-reset-btn')?.addEventListener('click', () => {
    stopTimer();
    if (state.selectedLesson) {
      state.secondsLeft = state.selectedLesson.durationMinutes * 60;
    }
    render();
  });

  document.getElementById('copy-prompt-btn')?.addEventListener('click', async (e) => {
    if (!state.selectedLesson) return;
    await navigator.clipboard.writeText(state.selectedLesson.blocks.practice.promptTemplate);
    e.currentTarget.textContent = '已複製 ✓';
    setTimeout(() => {
      e.currentTarget.textContent = '複製 Prompt';
    }, 1800);
  });

  document.querySelectorAll('[data-task-id]').forEach((cb) => {
    cb.addEventListener('change', async () => {
      const lesson = state.selectedLesson;
      if (!lesson) return;
      const taskId = cb.dataset.taskId;
      const prev = lesson.progress?.completedTasks ?? [];
      const next = cb.checked ? [...new Set([...prev, taskId])] : prev.filter((id) => id !== taskId);
      const nextStatus = lesson.progress?.status === 'completed' ? 'completed' : next.length ? 'in_progress' : 'not_started';
      await api(`/api/lessons/${encodeURIComponent(lesson.id)}/progress`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ completedTasks: next, status: nextStatus, timeSpentSeconds: state.elapsedSeconds }),
      });
      await loadAll(lesson.id);
    });
  });

  document.getElementById('save-notes-btn')?.addEventListener('click', async () => {
    const lesson = state.selectedLesson;
    if (!lesson) return;
    const notes = document.getElementById('lesson-notes-input').value;
    await api(`/api/lessons/${encodeURIComponent(lesson.id)}/progress`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ notes, timeSpentSeconds: state.elapsedSeconds }),
    });
    await loadAll(lesson.id);
  });

  document.getElementById('complete-lesson-btn')?.addEventListener('click', async () => {
    const lesson = state.selectedLesson;
    if (!lesson) return;
    stopTimer();
    const isCompleted = lesson.progress?.status === 'completed';
    const notes = document.getElementById('lesson-notes-input').value;
    const allIds = lesson.blocks.microTasks.tasks.map((t) => t.id);
    await api(`/api/lessons/${encodeURIComponent(lesson.id)}/progress`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: isCompleted ? 'in_progress' : 'completed',
        completedTasks: isCompleted ? lesson.progress?.completedTasks ?? [] : allIds,
        notes,
        timeSpentSeconds: state.elapsedSeconds,
      }),
    });
    await loadAll(lesson.id);
  });

  // Curriculum events
  document.querySelectorAll('[data-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.trackFilter = btn.dataset.filter;
      render();
    });
  });

  document.querySelectorAll('[data-open-lesson]').forEach((card) => {
    card.addEventListener('click', () => {
      const lesson = state.lessons.find((l) => l.id === card.dataset.openLesson);
      if (lesson) {
        selectLesson(lesson);
        state.activeTab = 'today';
        render();
      }
    });
  });

  // Radar events
  document.querySelectorAll('[data-generate-track]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const track = btn.dataset.generateTrack;
      state.generatingTrack = track;
      state.statusMessage = '';
      render();
      try {
        const res = await api('/api/discover/refresh', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ track }),
        });
        state.statusMessage = `已成功搜尋最新資料並生成：${res.lesson.title}`;
        await loadAll(res.lesson.id);
        selectLesson(res.lesson);
        state.activeTab = 'today';
      } catch (err) {
        state.statusMessage = err.message;
      } finally {
        state.generatingTrack = null;
        render();
      }
    });
  });

  document.getElementById('add-topic-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const keyword = document.getElementById('new-topic-input').value.trim();
    const track = document.getElementById('new-topic-track').value;
    if (!keyword) return;
    await api('/api/topics', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ keyword, track }),
    });
    await loadAll(state.selectedLesson?.id);
  });

  document.querySelectorAll('[data-delete-topic]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await api(`/api/topics/${encodeURIComponent(btn.dataset.deleteTopic)}`, {
        method: 'DELETE',
      });
      await loadAll(state.selectedLesson?.id);
    });
  });
}

function render() {
  const root = document.getElementById('app');
  if (!root) return;

  const content = state.loading
    ? '<div class="card">正在載入你的每日學習空間...</div>'
    : state.activeTab === 'today'
      ? renderTodayStudio()
      : state.activeTab === 'curriculum'
        ? renderCurriculum()
        : renderRadar();

  root.innerHTML = `
    ${renderTopbar()}
    <main class="main-container">${content}</main>
    ${renderSettingsModal()}
  `;
  bindEvents();
}

loadAll();
