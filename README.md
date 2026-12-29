# Antigravity 創作者每日實驗室 (Antigravity Creator Lab)

專為 Social Media 創作者（**Instagram / Threads**、**TikTok / 小紅書**）打造的 **Google Antigravity 每日 15–30 分鐘學習空間**。

## 核心功能
- **今日學習室**：15–30 分鐘專注計時器、三段式學習結構（概念速讀 → 實戰 Prompt 一鍵複製 → 動手微任務 Checklist）、學習筆記與連續打卡紀錄。
- **三大主題路線圖**：涵蓋 **度 Content**（文案與選題）、**整圖視覺**（`generate_image` 與 Carousel 排版）、**剪片自動化**（Reels / TikTok 腳本與 FFmpeg / MCP 工作流）。
- **靈感雷達**：每日自動從網上搜尋最新 Antigravity 工作流與官方文件，並透過 AI 合成新課堂（未設 `GEMINI_API_KEY` 時自動切換至精選保底模式）。

## 快速開始（零外部套件依賴）
需求：**Node.js 22+**（內置 `node:sqlite` 與 `--experimental-strip-types`）

```bash
npm start
```
啟動後於瀏覽器開啟 `http://localhost:3001`。

### 選配 `GEMINI_API_KEY`
1. 前往 [Google AI Studio](https://aistudio.google.com/apikey) 免費取得 API Key。
2. 打開網頁右上角「設定」，貼上 `GEMINI_API_KEY` 並儲存即可啟用即時網上搜尋與 AI 課程生成。

## 執行測試
```bash
npm test
```
