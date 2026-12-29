import type { DatabaseSync } from 'node:sqlite';
import {
  addSearchTopic,
  insertLesson,
  insertSearchLog,
  listLessons,
  listSearchTopics,
} from './db.ts';
import type { LessonRecord } from './types.ts';

const STARTER_LESSONS: LessonRecord[] = [
  {
    id: 'day-01-antigravity-mindset',
    dayNumber: 1,
    track: 'content',
    platform: 'all',
    title: 'Day 1：認識 Antigravity 創作者工作台 — 點解佢唔只係 Chatbot？',
    summary:
      '用 15 分鐘搞懂 Antigravity 的 Workspace、Artifact 與 Agent 思維，建立你的第一個 Social Media 內容資料夾。',
    durationMinutes: 15,
    blocks: {
      concept: {
        durationMinutes: 5,
        heading: '概念速讀：從「一問一答」升級到「Agent 幫手」',
        body: '好多創作者用 AI 只係開一個對話框問「幫我寫條 IG Post」，結果每次都要重新解釋自己嘅品牌語氣。Google Antigravity 嘅核心分別在於佢有 Workspace（資料夾記憶）、Artifact（計劃書/草稿/圖片成果物）同自訂 Rules / Skills。你只需要將品牌定位放喺 Workspace，Agent 就會記住你嘅風格，幫你一路做研究、寫稿、整圖甚至寫自動化腳本。',
        keyTakeaways: [
          'Workspace = 你嘅專屬創作工作室，入面可以放品牌指南、爆款筆記、素材庫。',
          'Artifact = Antigravity 幫你產出嘅結構化成果（例如內容計劃、圖片、HTML 預覽），唔會同聊天紀錄撈亂。',
          '學識用 /plan 先同 Agent 對齊大綱，先至動手寫稿或整圖，可以慳返一半修改時間。',
        ],
      },
      practice: {
        durationMinutes: 5,
        heading: '實戰 Prompt：建立 Social Media 專屬 Workspace',
        explanation:
          '打開 Antigravity App 或網頁版，新建一個資料夾 `social-media-studio`，貼上以下 Prompt 叫 Agent 幫你建立品牌檔案結構：',
        promptTitle: '初始化創作者 Workspace Prompt',
        promptTemplate: `幫我喺目前資料夾建立一個 Social Media 創作者工作區結構：
1. brand-voice.md（記錄我嘅語氣：親切、實用、香港/繁體中文混少許英文專有名詞）
2. content-ideas/（放每週選題同靈感）
3. assets/（放整好嘅封面圖同素材）
先用 /plan 列出建議目錄同 brand-voice.md 範本，等我確認先至建立檔案。`,
        tags: ['#入門必學', '#Workspace', '#度Content'],
      },
      microTasks: {
        durationMinutes: 5,
        heading: '今日動手微任務（5 分鐘）',
        tasks: [
          { id: 'd1-t1', label: '喺 Antigravity 開一個新 Project 或資料夾' },
          { id: 'd1-t2', label: '執行上面嘅 Prompt，生成你嘅第一份 brand-voice.md' },
          { id: 'd1-t3', label: '寫低 3 個你平時最常發佈嘅內容主題入去' },
        ],
      },
    },
    sources: [
      {
        title: 'Google Antigravity Docs — Overview',
        url: 'https://antigravity.google/docs/overview/',
      },
      {
        title: 'Why Marketers Choose Google Antigravity',
        url: 'https://antigravity.google/use-cases/marketer/',
      },
    ],
    isAiGenerated: false,
    createdAt: '2026-12-20T08:00:00.000Z',
  },
  {
    id: 'day-02-brand-voice-rules',
    dayNumber: 2,
    track: 'content',
    platform: 'ig_threads',
    title: 'Day 2：用 Antigravity Rules 鎖定你嘅 IG / Threads 專屬語氣',
    summary:
      '唔想每次都要重複提 AI「唔好太官方、要加廣東話口語」？今日學識寫一條 Rule，令 Agent 永遠記得你嘅發文風格。',
    durationMinutes: 20,
    blocks: {
      concept: {
        durationMinutes: 5,
        heading: '概念速讀：咩係 Rules？點解比每次 Prompt 更有效？',
        body: '喺 Antigravity 入面，Rules 係「永遠生效嘅背景守則」。只要設定好一條 Rule，之後無論你叫 Agent 寫 Threads 廢文、IG Carousel 文案定係回覆留言，佢都會自動遵守你設定嘅字數、Emoji 習慣、禁用詞彙同排版節奏。',
        keyTakeaways: [
          'Rules 適合放「永遠不變」嘅品牌限制（例如：禁用「總而言之」、每段唔超過 3 行）。',
          '可以分 Global Rule（所有專案通用）同 Workspace Rule（只限某個 IG 帳號）。',
        ],
      },
      practice: {
        durationMinutes: 8,
        heading: '實戰設定：IG & Threads 語氣 Rule 範本',
        explanation:
          '你可以直接叫 Antigravity 幫你建立一條 Workspace Rule，或者參考以下結構放入 Customizations > Rules：',
        promptTitle: '建立 IG/Threads 語氣 Rule Prompt',
        promptTemplate: `幫我建立一條 Workspace Rule，命名為 threads-ig-voice：
- 語言：繁體中文為主，自然融入香港創作者常用口語，保留專業英文詞彙（例如 Hook, CTA, Workflow）。
- Threads 貼文：第一句必須係反直覺 Hook，控制在 120 字內，唔好用太多 hashtag。
- IG Caption：分段清晰，每段最多 2-3 句，結尾必須有一個引導留言嘅問題（CTA）。`,
        tags: ['#Rules', '#Threads文案', '#IG經營'],
      },
      microTasks: {
        durationMinutes: 7,
        heading: '今日動手微任務（7 分鐘）',
        tasks: [
          { id: 'd2-t1', label: '喺 Antigravity 設定好一條 threads-ig-voice Rule' },
          { id: 'd2-t2', label: '測試叫 Agent 寫 3 條關於你專業領域嘅 Threads 短文' },
          { id: 'd2-t3', label: '微調 Rule 入面嘅禁用詞，直至語氣似足你自己' },
        ],
      },
    },
    sources: [
      {
        title: 'Antigravity Docs — Rules',
        url: 'https://antigravity.google/docs/rules/',
      },
    ],
    isAiGenerated: false,
    createdAt: '2026-12-21T08:00:00.000Z',
  },
  {
    id: 'day-03-generate-image-xhs-cover',
    dayNumber: 3,
    track: 'image',
    platform: 'tiktok_xhs',
    title: 'Day 3：用 generate_image 製作高點擊率小紅書 / IG 封面底圖',
    summary:
      '學習用 Antigravity 內置嘅 generate_image 工具，按比例（3:4 或 1:1）生成乾淨、留白位置啱啱好嘅社群封面底圖。',
    durationMinutes: 20,
    blocks: {
      concept: {
        durationMinutes: 5,
        heading: '概念速讀：點樣 Prompt 先至唔會整出「AI 味太重」嘅圖？',
        body: 'Social Media 封面圖最忌畫面太雜亂、無位放標題字。喺 Antigravity 呼叫 generate_image 時，記得指定 AspectRatio（小紅書 / IG 豎圖用 3:4，Square 用 1:1），並明確要求「留白區域 (negative space)」同「雜誌編輯風格 / 實拍光影」，咁樣出嚟嘅圖先至高級又易加字。',
        keyTakeaways: [
          '小紅書與 IG 最佳豎圖比例為 3:4；YouTube Shorts / Reels 封面可用 9:16。',
          'Prompt 要講明光線（soft morning daylight）、材質（matte paper, warm desk）同構圖留白（clean negative space at top for headline）。',
        ],
      },
      practice: {
        durationMinutes: 8,
        heading: '實戰 Prompt：生成小紅書 3:4 質感封面底圖',
        explanation:
          '直接貼上以下指令俾 Antigravity，佢會自動呼叫 generate_image 並將圖片存成 Artifact 俾你預覽：',
        promptTitle: '小紅書質感封面底圖 Prompt',
        promptTemplate: `請用 generate_image 幫我生成 2 張唔同風格嘅 3:4 封面底圖，主題係「每日 15 分鐘 AI 創作工作桌」：
1. 風格 A：暖色調木質書桌俯拍，一杯手沖咖啡同極簡筆記本，上方 35% 保持乾淨淺米色留白方便我加標題字，自然晨光，高質感雜誌攝影感，圖片內不要有任何文字。
2. 風格 B：極簡立體黏土風插畫，柔和鼠尾草綠背景，中間偏下放一個發光筆記本 icon，上方留白。`,
        tags: ['#整圖', '#generate_image', '#小紅書封面'],
      },
      microTasks: {
        durationMinutes: 7,
        heading: '今日動手微任務（7 分鐘）',
        tasks: [
          { id: 'd3-t1', label: '用 generate_image 生成 2 張 3:4 封面圖' },
          { id: 'd3-t2', label: '揀出構圖留白最好嘅一張，嘗試要求 Agent 微調色調或構圖' },
        ],
      },
    },
    sources: [
      {
        title: 'Antigravity Artifacts & Image Generation',
        url: 'https://antigravity.google/docs/features/',
      },
    ],
    isAiGenerated: false,
    createdAt: '2026-12-22T08:00:00.000Z',
  },
  {
    id: 'day-04-xhs-hook-skill',
    dayNumber: 4,
    track: 'content',
    platform: 'tiktok_xhs',
    title: 'Day 4：製作你嘅第一個 Agent Skill —「爆款標題與 Hook 產生器」',
    summary:
      '將寫爆款標題嘅方法論寫成一份 SKILL.md，以後只要喺 Antigravity 講句「幫我度 10 個小紅書標題」，Agent 就會自動套用公式。',
    durationMinutes: 25,
    blocks: {
      concept: {
        durationMinutes: 6,
        heading: '概念速讀：Skills 同 Rules 有咩分別？',
        body: 'Rules 係「背景永遠遵守嘅規矩」，而 Skills（SKILL.md）係「需要先至載入嘅專業技能包」。你可以將「小紅書痛點標題公式」、「Threads 引戰型開頭」、「IG 乾貨滑動圖文結構」打包成一個 Skill，唔會平時浪費 Token，只有度 Content 時先精準觸發。',
        keyTakeaways: [
          '每個 Skill 都係一個資料夾入面放住 SKILL.md（頂部有 YAML description 話俾 Agent 知幾時要用佢）。',
          'Description 寫得愈具體（例如提到「小紅書標題、Reels Hook、開頭黃金 3 秒」），Agent 就愈準確自動載入。',
        ],
      },
      practice: {
        durationMinutes: 10,
        heading: '實戰 SKILL.md：Social Media Hook & 標題大師',
        explanation:
          '叫 Antigravity 喺 `.agent/skills/viral-hooks/SKILL.md` 建立以下技能檔：',
        promptTitle: '建立 viral-hooks Skill 的指令',
        promptTemplate: `幫我喺 .agent/skills/viral-hooks/SKILL.md 建立一個新 Skill，包含以下結構：
- name: viral-hooks
- description: 當我要為小紅書、TikTok、Reels 或 Threads 構思爆款標題、開頭 Hook 或吸引點擊的封面文案時使用。
- 內容要求：每次必須提供 4 種類型共 8 個選項（痛點共鳴型、反直覺顛覆型、數字清單型、結果展示型），每個標題控制在 18 字以內。`,
        tags: ['#AgentSkills', '#爆款標題', '#度Content'],
      },
      microTasks: {
        durationMinutes: 9,
        heading: '今日動手微任務（9 分鐘）',
        tasks: [
          { id: 'd4-t1', label: '建立 .agent/skills/viral-hooks/SKILL.md' },
          { id: 'd4-t2', label: '開新對話測試：「我條片想講點樣用 AI 整理相簿，幫我度小紅書標題」' },
          { id: 'd4-t3', label: '檢查 Agent 係咪自動載入咗 viral-hooks Skill' },
        ],
      },
    },
    sources: [
      {
        title: 'Antigravity Docs — Agent Skills',
        url: 'https://antigravity.google/docs/skills/',
      },
      {
        title: 'Google Codelab — Authoring Antigravity Skills',
        url: 'https://codelabs.developers.google.com/getting-started-with-antigravity-skills',
      },
    ],
    isAiGenerated: false,
    createdAt: '2026-12-23T08:00:00.000Z',
  },
  {
    id: 'day-05-video-script-storyboard',
    dayNumber: 5,
    track: 'video',
    platform: 'tiktok_xhs',
    title: 'Day 5：短影音 30 秒分鏡腳本 — 用 Antigravity 寫出有節奏嘅 Reels / TikTok',
    summary:
      '剪片前最花時間係寫分鏡同控制節奏。今日學識點樣叫 Antigravity 一次過生成「畫面、口播、字幕、B-roll 建議」四欄式分鏡表。',
    durationMinutes: 20,
    blocks: {
      concept: {
        durationMinutes: 5,
        heading: '概念速讀：短影音節奏黃金法則（3-15-10 秒結構）',
        body: '一條 30 秒嘅 IG Reels 或 TikTok/小紅書短片，頭 3 秒決定留存率（視覺鉤子 + 痛點一句話），中間 15 秒講乾貨（每 3–5 秒要轉畫面或加 B-roll），最後 10 秒做總結同引導收藏/留言。叫 Antigravity 寫腳本時，一定要指定佢輸出表格格式同埋標明秒數。',
        keyTakeaways: [
          '唔好只叫 AI「寫一條短片腳本」，要規定「每段唔超過 5 秒」同「必須附帶畫面動作提示」。',
          '可以要求 Agent 同時生成「拍片前準備清單 (Props & B-roll List)」。',
        ],
      },
      practice: {
        durationMinutes: 8,
        heading: '實戰 Prompt：四欄式 Reels / TikTok 分鏡表',
        explanation: '將你嘅主題填入 `[主題]`，貼俾 Antigravity 即可生成可直接拎去拍同剪嘅分鏡表：',
        promptTitle: '30 秒短影音分鏡腳本 Prompt',
        promptTemplate: `幫我寫一條 30 秒 IG Reels / 小紅書豎屏短片分鏡腳本，主題係：[主題，例如：返工族點樣用 AI 10 分鐘做完週報]。
請用 Markdown 表格輸出，包含 5 欄：
1. 時間軸（例如 0:00-0:03）
2. 畫面鏡位 / B-roll 建議
3. 畫面大字（控制在 8 字內）
4. 口播台詞（自然口語，每段 1-2 句）
5. 剪輯轉場 / 音效提示（例如 Whoosh, Pop）
最後再幫我列出一份拍攝前 B-roll 補拍清單。`,
        tags: ['#剪片前準備', '#Reels腳本', '#TikTok'],
      },
      microTasks: {
        durationMinutes: 7,
        heading: '今日動手微任務（7 分鐘）',
        tasks: [
          { id: 'd5-t1', label: '揀一個你下條想拍嘅主題，跑一次四欄式分鏡 Prompt' },
          { id: 'd5-t2', label: '叫 Agent 針對頭 3 秒 Hook 改寫 3 個更吸睛嘅版本' },
        ],
      },
    },
    sources: [
      {
        title: 'Automating Content Creation with Google Antigravity',
        url: 'https://medium.com/no-time/how-to-automate-content-creation-using-google-antigravity-ai-d26a3b215cc2',
      },
    ],
    isAiGenerated: false,
    createdAt: '2026-12-24T08:00:00.000Z',
  },
  {
    id: 'day-06-ig-carousel-html-generator',
    dayNumber: 6,
    track: 'image',
    platform: 'ig_threads',
    title: 'Day 6：零 Canva 煩惱！用 Antigravity 寫 HTML 範本批量出 IG Carousel 圖卡',
    summary:
      'IG 滑動圖文 (Carousel) 每次逐頁拉排版好攰？試下叫 Antigravity 用 HTML/CSS 生成統一字體同配色嘅 5 頁圖卡，再用瀏覽器截圖直接匯出！',
    durationMinutes: 25,
    blocks: {
      concept: {
        durationMinutes: 6,
        heading: '概念速讀：點解創作者會用 Antigravity「寫網頁」嚟整 IG 圖？',
        body: '因為 HTML + CSS 嘅排版精準度極高！只要 Antigravity 幫你寫好一套 1080×1350px (4:5) 嘅圖卡範本，下次你只要俾一段新文章佢，佢就可以 10 秒內幫你生成 6 張風格完全一致、對齊完美嘅 IG Carousel 卡片，仲可以透過內置瀏覽器自動截圖輸出 PNG！',
        keyTakeaways: [
          'IG Carousel 最佳尺寸為 1080×1350px（4:5 豎版，佔據手機螢幕最多版面）。',
          '結合 Screenshot 標註功能，邊頁字太多或留白唔夠，圈住張圖就可以叫 Agent 即時改。',
        ],
      },
      practice: {
        durationMinutes: 10,
        heading: '實戰 Prompt：一鍵生成 IG Carousel 圖卡組',
        explanation: '喺 Antigravity 執行以下指令，體驗「用程式碼自動出圖」嘅極速快感：',
        promptTitle: 'IG Carousel 圖卡產生器 Prompt',
        promptTemplate: `幫我製作一個 5 頁嘅 IG Carousel (1080x1350px, 4:5 比例) HTML 預覽頁面：
- 主題：5 個提升專注力嘅早晨習慣
- 視覺風格：極簡暖紙白底色 (#FAF8F5)、深炭灰標題、鼠尾草綠重點標記，每頁底部保留頁碼 (01/05) 同我嘅帳號 @creator.lab。
- 第 1 頁係大標題封面，第 2-4 頁每頁一個重點配大數字，第 5 頁係收藏提醒 CTA。
生成後幫我開本地伺服器預覽，並確認每頁字體夠大、手機睇都清晰。`,
        tags: ['#整圖', '#IGCarousel', '#批量出圖'],
      },
      microTasks: {
        durationMinutes: 9,
        heading: '今日動手微任務（9 分鐘）',
        tasks: [
          { id: 'd6-t1', label: '叫 Antigravity 生成 5 頁 1080x1350px Carousel HTML' },
          { id: 'd6-t2', label: '試下叫 Agent 改換配色（例如改做黑底金字或復古報紙風）' },
        ],
      },
    },
    sources: [
      {
        title: 'Antigravity Browser Automation & Screenshots',
        url: 'https://antigravity.google/docs/ide/browser/',
      },
    ],
    isAiGenerated: false,
    createdAt: '2026-12-25T08:00:00.000Z',
  },
  {
    id: 'day-07-ffmpeg-auto-clip-subtitle',
    dayNumber: 7,
    track: 'video',
    platform: 'all',
    title: 'Day 7：用 Antigravity + FFmpeg 自動剪走靜音停頓位（Jump Cut）',
    summary:
      '唔使自己逐秒拉時間軸剪「er… uh…」同空白位！學識點樣叫 Antigravity 寫一條 Python/FFmpeg 指令，自動幫你粗剪口播片。',
    durationMinutes: 25,
    blocks: {
      concept: {
        durationMinutes: 6,
        heading: '概念速讀：點解 Antigravity 最適合做「粗剪自動化」？',
        body: '拍完 10 分鐘口播片，最消磨意志嘅係剪走停頓位同換氣空白。即使你完全唔識寫程式，Antigravity 可以幫你檢查電腦有冇裝 `ffmpeg`，然後幫你寫一個小腳本自動偵測低音量片段並剪走（Auto Jump Cut），幫你慳返 70% 粗剪時間，之後先入 CapCut / Premiere 加特效。',
        keyTakeaways: [
          'FFmpeg 係免費開源嘅命令列剪片神器，Antigravity 好擅長寫同執行 FFmpeg 指令。',
          '呢個方法特別適合知識型 YouTuber、IG 講解短片同小紅書口播。',
        ],
      },
      practice: {
        durationMinutes: 10,
        heading: '實戰 Prompt：建立一鍵自動去靜音腳本',
        explanation: '將你條原始口播片放入工作資料夾，然後俾以下指令 Antigravity：',
        promptTitle: '自動粗剪口播片 Prompt',
        promptTemplate: `幫我喺目前資料夾寫一個 Python 腳本 auto_trim.py：
1. 檢查環境有冇 ffmpeg（無就話我知點裝）。
2. 讀取指定嘅 mp4 影片，偵測超過 0.6 秒嘅靜音停頓位（音量低於 -35dB），前後保留 0.15 秒緩衝避免咬字被剪斷。
3. 自動剪接並匯出成 output_trimmed.mp4，保持原本畫質同音質。
先用 /plan 講解你打算點做，等我確認再寫程式。`,
        tags: ['#剪片自動化', '#FFmpeg', '#口播粗剪'],
      },
      microTasks: {
        durationMinutes: 9,
        heading: '今日動手微任務（9 分鐘）',
        tasks: [
          { id: 'd7-t1', label: '喺電腦確認 Antigravity 幫你生成咗 auto_trim.py 腳本' },
          { id: 'd7-t2', label: '用一條 30 秒測試影片試跑一次，聽下轉接位自唔自然' },
        ],
      },
    },
    sources: [
      {
        title: 'Antigravity Docs — Dynamic Workflows',
        url: 'https://antigravity.google/docs/dynamic-workflows/',
      },
    ],
    isAiGenerated: false,
    createdAt: '2026-12-26T08:00:00.000Z',
  },
  {
    id: 'day-08-trend-research-browser',
    dayNumber: 8,
    track: 'content',
    platform: 'ig_threads',
    title: 'Day 8：用 Antigravity 瀏覽器自動搜集今日熱話，整理成 5 個 IG 選題',
    summary:
      '每日唔知拍咩好？學識派 Antigravity 去指定新聞或社群網站自動抓重點，再結合你嘅領域轉化成「今日必追選題」。',
    durationMinutes: 20,
    blocks: {
      concept: {
        durationMinutes: 5,
        heading: '概念速讀：Agent 幫你做「每日早報 + 選題轉譯」',
        body: '好多爆款內容都係「舊行業知識 + 新熱點話題」。Antigravity 具備搜尋同瀏覽網頁能力，你可以設定一個固定流程：叫佢每日早上睇完最新科技/設計/生活新聞，自動幫你篩選 3 條最啱你受眾嘅新聞，並即場寫出切入角度。',
        keyTakeaways: [
          '唔好只叫佢「總結新聞」，要叫佢「用我受眾關心嘅角度，寫出呢單新聞對佢哋有咩影響」。',
          '呢個流程可以結合 Google Sheets MCP 直接寫入你嘅選題庫。',
        ],
      },
      practice: {
        durationMinutes: 8,
        heading: '實戰 Prompt：每日熱點轉譯選題器',
        explanation: '試下用呢個 Prompt 叫 Antigravity 幫你做今日份量嘅 Content Research：',
        promptTitle: '熱點轉譯選題 Prompt',
        promptTemplate: `幫我搜尋今日關於「AI 創作工具 / Social Media 趨勢」嘅 3 條最新資訊，然後根據我嘅 brand-voice.md，為每條資訊度出 1 個 IG Carousel 標題同 1 條 Threads 短評，整理成一個 Markdown 表格存入 content-ideas/today.md。`,
        tags: ['#度Content', '#熱點選題', '#自動化研究'],
      },
      microTasks: {
        durationMinutes: 7,
        heading: '今日動手微任務（7 分鐘）',
        tasks: [
          { id: 'd8-t1', label: '執行一次熱點轉譯選題 Prompt' },
          { id: 'd8-t2', label: '從 3 個建議入面揀 1 個，叫 Agent 展開寫成完整草稿' },
        ],
      },
    },
    sources: [
      {
        title: 'Google Codelab — Building with Google Antigravity',
        url: 'https://codelabs.developers.google.com/building-with-google-antigravity',
      },
    ],
    isAiGenerated: false,
    createdAt: '2026-12-27T08:00:00.000Z',
  },
];

export function seedDatabaseIfEmpty(db: DatabaseSync): void {
  const existing = listLessons(db);
  if (existing.length === 0) {
    for (const lesson of STARTER_LESSONS) {
      insertLesson(db, lesson);
    }
  }

  const topics = listSearchTopics(db);
  if (topics.length === 0) {
    addSearchTopic(db, {
      id: 'topic-content-1',
      keyword: 'Google Antigravity social media content creation workflow',
      track: 'content',
      enabled: true,
    });
    addSearchTopic(db, {
      id: 'topic-image-1',
      keyword: 'Google Antigravity generate image carousel design',
      track: 'image',
      enabled: true,
    });
    addSearchTopic(db, {
      id: 'topic-video-1',
      keyword: 'Google Antigravity automate video clipping reels shorts',
      track: 'video',
      enabled: true,
    });

    insertSearchLog(db, {
      id: 'seed-log-1',
      topicId: 'topic-content-1',
      track: 'content',
      title: 'Use case: Why marketers choose Google Antigravity',
      url: 'https://antigravity.google/use-cases/marketer/',
      snippet:
        'Build custom skills, run workflows in parallel, install Google Workspace plugins, and steer campaign artifacts.',
      sourceType: 'official_docs',
      discoveredAt: '2026-12-28T08:00:00.000Z',
    });
    insertSearchLog(db, {
      id: 'seed-log-2',
      topicId: 'topic-video-1',
      track: 'video',
      title: 'How to Automate Content Creation using Google Antigravity AI',
      url: 'https://medium.com/no-time/how-to-automate-content-creation-using-google-antigravity-ai-d26a3b215cc2',
      snippet:
        'End-to-end workflow from YouTube link to clipped short-form videos, Airtable review, and multi-platform scheduling.',
      sourceType: 'web_search',
      discoveredAt: '2026-12-28T08:05:00.000Z',
    });
  }
}
