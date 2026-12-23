# 聞思法苑 DharmaNote｜系統技術架構

- 版本：v1.0｜2026-12-23
- 對照：[PRD](PRD.md)、[DATABASE](DATABASE.md)、[ROADMAP](ROADMAP.md)
- 本文件為決策與設計規格，並非已實作或已驗證的 API 文件。所有版本、外部服務端點、條款須在導入階段確認。

## 1. 架構決策（ADR）

| ADR | 決策 | 理由及限制 |
|---|---|---|
| 01 | Offline-first PWA；React + TypeScript + Vite | Windows 開發、iPad 主畫面、瀏覽器共用，第一階段不依賴 Mac 或原生簽署。須接受瀏覽器資料可能被清除。 |
| 02 | IndexedDB + Dexie.js | 結構化本機儲存、索引、交易、遷移；不使用 localStorage 存主資料。 |
| 03 | React Flow（@xyflow/react）+ ELK.js 或等效樹狀配置 | 自訂節點、觸控及關聯；P0 先用單純樹形配置，驗證大樹效能後才增加複雜排版。 |
| 04 | Service Worker / Workbox（可用 Vite PWA 外掛） | 版本化 app shell、離線導航；不在 cache 存唯一筆記。所有必要 assets 自託管。 |
| 05 | P0 無後端、無登入 | IndexedDB + 完整備份即可上課；以 ports/adapters 預留 P1 API。 |
| 06 | P1 ASP.NET Core Web API | 延用 C# 能力；採專案建立時受支援的 .NET LTS（先確認開發環境，非既有 WinForms .NET 4.8 限制）。 |
| 07 | P2 PostgreSQL + EF Core（建議） | 交易、revision、同步游標；若改 SQL Server 或 Firestore 需 ADR，不同資料模型不得直接硬套。 |
| 08 | Firebase Hosting 或等效 HTTPS 靜態託管 | P0 可靜態發布；是否開啟計費、部署與服務採購需明確批准。後端主機另決。 |
| 09 | 檢索優先於模型生成 | 經論原文由資料源取回，由 AI 排序而非撰寫，人工確認後才回填。 |
| 10 | 先本機備份交換，後網路同步 | 避免一開始引入分散式衝突與帳號複雜性。 |

## 2. 整體拓樸

```mermaid
flowchart TB
  subgraph IPAD["iPad / Windows PWA（P0 即可完全離線）"]
    UI["心智圖・大綱・課堂速記・待查清單"]
    APP["Use cases / domain validation"]
    REPO["Repository ports"]
    DB[("IndexedDB / Dexie")]
    SW["Service Worker + versioned assets"]
    BK["JSON 備份及還原 / Markdown / OPML"]
    UI --> APP --> REPO --> DB
    SW --> UI
    APP --> BK
  end
  subgraph NET["P1 / P2（連網且經同意才啟動）"]
    API["ASP.NET Core Web API"]
    JOB["Citation search orchestrator"]
    SRC["CBETA source adapter"]
    LLM["AI ranking adapter"]
    SYNC["Sync service (P2)"]
    PG[("PostgreSQL (P2)")]
    API --> JOB
    JOB --> SRC --> CORPUS["合法文獻來源"]
    JOB --> LLM --> MODEL["OpenAI / Gemini API"]
    API --> SYNC --> PG
  end
  APP -. authorized HTTPS .-> API
```

## 3. 邏輯分層及建議目錄

```text
DharmaNote/
  AGENTS.md                       # 專案根目錄
  PRD.md ARCHITECTURE.md DATABASE.md UIUX.md ROADMAP.md
  apps/web/
    src/
      app/                        # 路由、依賴注入、錯誤邊界
      features/
        courses/ lessons/ mindmap/ notes/ citations/ backup/ offline/
      domain/                     # 實體、狀態機、規則、純函式
      application/                # Use cases；交易與操作協調
      infrastructure/
        db/                       # Dexie schema、migration、repository
        backup/                   # 序列化、驗證、匯入交易
        importers/ exporters/     # OPML / MD / JSON；安全解析
        api/                      # P1 HTTP client；P0 manual adapter
      shared/                     # UI primitives、本機 utilities
      pwa/                        # SW lifecycle、離線完整性檢查
    public/                       # manifest、圖示、離線靜態資源
    tests/
      unit/ integration/ e2e/
  services/api/                   # P1 才建立
    DharmaNote.Api/
    DharmaNote.Application/
    DharmaNote.Domain/
    DharmaNote.Infrastructure/
    DharmaNote.Tests/
  contracts/                      # JSON schema / API DTO examples；共用契約
  fixtures/                       # 自製示例或符合授權的測試資料，無私密原稿
  docs/adr/ docs/test-evidence/ docs/status.md
```

UI 不直接寫 IndexedDB 或 fetch 外部服務；透過 application use case 和 repository。Domain 不依賴 React、Dexie、HTTP。Repository 實作可替換，測試能以記憶體或 fixture 模擬。跨物件操作交由一個交易；不要讓 React state 成為唯一資料來源。

## 4. P0 本機流程

### 4.1 啟動／安裝

首次開啟需連網，以 HTTPS 或本機開發環境完成：
1. 載入 versioned app shell：HTML、JS、CSS、icons、必要字型／圖資及 library bundle；禁止外部 runtime CDN。
2. 註冊 SW、預快取 manifest 內所有核心資源；以實際 cache entry 檢查，而不只看 navigator.onLine。
3. 初始化或遷移 IndexedDB，transaction 實際讀寫小型健康檢查資料。
4. 根據使用者選擇導入教材，檢核附件存在與 checksum。
5. 提供 Safari 加入主畫面指南，檢查 standalone 啟動及已準備狀態（不假設所有瀏覽器支援相同 API）。
6. 可嘗試 storage.persist / persisted / estimate；以 feature detection 並顯示結果。授權不保證永久保存。
7. 使用者開飛航模式，從主畫面關閉後重開，試著閱讀教材與保存測試筆記，才算完成課前驗證。

離線 readiness 結果：READY（核心快取、DB、選定教材完整）；PARTIAL（部分資源缺少）；FAILED（不可讀寫或核心缺失）；UNKNOWN（未實際檢查）。另顯示 storage persistence、最近備份與實機驗證時間，不把它們混為 READY。

### 4.2 SW 快取與更新

- 以 buildHash 版本化 app shell；靜態資產 cache-first；導航只在本 origin 且路由允許範圍回傳已完整預快取的 app shell。
- 不快取 POST、認證、API 私密回應、任意外部 URL。教材資料與筆記在 IndexedDB，非 app shell cache。
- 安裝新 SW 時需所有必要資源成功，否則保留舊 SW，不清掉舊 cache。
- 更新提示：「有新版本」，課堂模式預設延後；先提交草稿，提示備份，經使用者同意才切換。
- DB schema 與 app 版本需相容；多分頁要求關閉舊連線、等待 migration；避免舊 app 寫入新 schema。更新失敗提供錯誤／重試與備份路徑，不使用 deleteDatabase 當作修復。
- 測試首次開啟（未快取）離線會有清楚提示或平台原生失敗；不可聲稱未曾下載即可離線。
- 以實機確認 iPadOS 主畫面 app、Safari 分頁儲存是否隔離；不要假定兩者自動共享。

### 4.3 速記、草稿、保存

```text
輸入變更 -> 更新記憶體 draft
          -> debounce 300ms（建議） -> 持久化 Draft transaction
按保存 -> 驗證至少有實質線索/正文 -> transaction:
          讀目前 revision -> 寫 ClassNote + NoteVersion
          -> 設定校對狀態（引文 Pending）-> 刪除對應 Draft
交易 commit -> 顯示已儲存 -> 保持當前節點、清空新筆記表單
交易 abort  -> 保留 draft -> 顯示失敗／複製文字／重試
```

- debounce 只是減少寫入，切換節點、離開表單、visibilitychange 可盡力 flush；不能依賴 unload 或背景工作保證寫入。
- 顯示保存狀態；避免重複觸擊建立兩筆，對應 draftId / clientMutationId 去重。
- 草稿寫入及保存使用 transaction，不應把「已儲存」顯示於 add/put promise 尚未整體提交時。
- 讀取錯誤、quota、version conflict 分類處理，任何恢復步驟先提供備份，不自動清資料。

## 5. 匯入、備份及附件

- Markdown：限定標題、清單與純文字；OPML：限定 outline/query 節點，禁用外部實體、外部網路解析，限制深度／筆數／檔案大小；JSON 使用 schema 驗證。
- PDF 為可選本機附件，P0 不做解析、OCR 或雲端上傳。附件若有，完整備份採 base64/sha256 與大小限制；參見 DATABASE。
- 還原：解碼 → schemaVersion、欄位、大小、ID、參照、循環、checksum 驗證 → 預覽 → 先要求安全備份 → 以單一 transaction 提交。P0 提供整體取代（明確確認），不支援未經設計的盲目合併；備份失敗或驗證失敗不提交。
- 支援 File/Blob 下載及 iPad 系統分享（feature detection），不可假設 File System Access API 或 Web Share 一定存在；若下載不可用提供可複製 JSON（大檔需指引替代）。
- 匯入及所有 UI 顯示採純文字或 sanitization。不要將來自講義、佛典、AI 或 HTML 的內容當可信指令執行。

## 6. P1 引文溯源（後端）

### 6.1 Ports

| Port | 方法意圖 |
|---|---|
| ScriptureSource | resolveWorks(hint), searchFragments(query), fetchPassage(locator) |
| CitationRanker | suggestQueries(hint, fragments), rankCandidates(hint, candidates) |
| CitationJobStore | create / get / cancel / retryIdempotent |
| ConsentPolicy | validateOutboundFields / approved source / retention |

實際外部 URL、認證、分頁、限流、回傳格式由導入時的官方文件驗證，測試先用固定 fixture。候選必須能對回 source adapter 的真實來源證據，不能直接信任模型回傳的原文、經號或 URL。

### 6.2 檢索鏈路

1. 僅傳已同意的必要線索：典籍名、前後文、關鍵字、選配的非敏感課程主題。預設排除教授師完整開示、心得、私人教材。
2. 保存 raw 規格並建立獨立 normalized query：去標點、Unicode 正規化、別名與繁簡／異體字變體。不得改原始速記及原典。
3. 優先 resolve works；同典籍精確片段搜尋、兩片段順序及距離；未果再跨典籍及近似文字；保留每種 query。
4. 取回候選完整語意段落／上下文（尊重授權與範圍限制）、版本、作者／譯者、卷品、定位、來源連結。
5. 按同典籍、原字匹配、前後文順序及差異排序；AI 只可針對候選 ID 評估，回傳結構化 JSON（candidateId, rationale, querySuggestions）。不能創造候選 ID 或改寫原文。
6. 檢查 AI DTO schema、候選 ID allowlist、來源定位及 passage fingerprint；拒絕無證據項。候選分數僅排序，不代表統計可信度。
7. 只在使用者確認時建立 CitationReference，保留原文快照／允許的片段、定位、版本、來源及驗證時間；不能由 AI 自動確認。

### 6.3 API 契約提案（自家 API 非 CBETA API）

API 前綴 /api/v1；TLS；受保護端點需要使用者授權（P1 部署前必須實作存取控制／個人部署認證）。限流、超時、大小限制、結構化錯誤。所有 mutation 接受 Idempotency-Key／操作 UUID，伺服器按使用者與 key 去重。

| Method / path | 請求及回傳 |
|---|---|
| POST /citation-jobs | noteId、noteRevision、sourceHint?、fragmentStart?、fragmentEnd?、keywords[]、rawFragment?、consentId。回 202 {jobId,status}。 |
| GET /citation-jobs/{jobId} | {jobId,status,attempt,candidates[],error?,updatedAt}；候選如 DATABASE。 |
| POST /citation-jobs/{jobId}/cancel | 取消未完成工作；已完成結果保留。 |
| POST /citation-jobs/{jobId}/retry | 建立或排程新 attempt，noteRevision 變動時須新 job。 |
| GET /works?query=... | 典籍名稱索引或合法資料源檢索，回傳 workIds/sourceIds。 |
| GET /health | 只揭露服務健康，不含金鑰與私人資訊。 |
| POST /sync/push（P2） | deviceId、operations[{operationId,entityType,entityId,baseRevision,payload,tombstone?}]；回每筆 accepted/conflict/error。 |
| GET /sync/pull?cursor=...（P2） | ordered changes、nextCursor、hasMore；禁止跨帳號資料存取。 |

示意錯誤 body：{"code":"SOURCE_RATE_LIMIT","message":"來源暫時限制查詢","retryable":true,"retryAfterSeconds":60,"correlationId":"..."}。400 不合法、401/403 認證授權、409 衝突、413 過大、429 限流、5xx 服務故障；不把內部 stack trace 給客戶端。

後端所有外部呼叫使用 HttpClientFactory（或適當 provider client）、取消 token、timeout、有限次 exponential backoff + jitter、遵從 Retry-After，對非冪等操作不盲目重試。P1 搜尋要可續查，避免重複付費；紀錄 job 狀態與必要錯誤但不 log 引文或 key。模型不可用仍回傳文獻搜尋結果。P0 本機手動確認沒有後端依賴。

## 7. P2 同步策略

- 初期使用 JSON 手動交換。網路同步是 opt-in；本機匿名／遠端帳號資料需明確綁定。
- 同一交易寫 entity、version、outbox，使用 UUID operationId；同步成功 ACK 後才標記 outbox 完成。
- Server transaction 檢查 baseRevision；相符才接受並分配 revision 與單調 server sequence；不相符回 409 或 per-operation conflict。
- 不以裝置時間做最後寫入勝出；保留 local/server/base 快照，UI 逐筆比較、選擇或手動合併；使用者解決後寫新 revision。
- pull cursor 不以時間戳取代；同一帳號順序應用，remote change 與本機 pending 衝突則另存，不覆蓋。
- 刪除走 tombstone；垃圾桶、備份與延遲同步納入保留期；清除需明確操作及伺服器端授權。
- 網路回來、App 前景、使用者按同步才觸發；不要承諾 iPad 背景同步可靠。
- 資料包內容以 version/source/hash 管理，新包驗證後才原子切換索引；舊包在確認後清理，不影響筆記和已確認引文。

## 8. 安全、權限與供應商

- API Key 全留後端（environment secret / managed secrets）；禁止放入 VITE_*、SW、manifest、IndexedDB、Git、備份。用 .env.example 只列名稱。
- HTTPS、CORS allowlist、CSRF／token 策略依認證方式；服務端 tenant 驗證、輸入長度、rate limit、分頁；依 OWASP 基本防護。
- 第三方來源 URL 只用 allowlist adapter；避免 SSRF、任意 URL fetch。AI 輸入文件屬不可信資料；不得執行其中指令。用結構化 DTO、allowlist 防止外部內容觸發寫入／動作。
- 本機 IndexedDB 非加密保險箱；共享 iPad 或備份外流有風險。備份由使用者存於可信位置；未來可選加密備份，但不要自製加密。
- 不送私人課堂內容作分析遙測；不宣稱雲端供應商零留存。連網前驗證使用者同意、授權、資料保留政策、付費與 quota。
- 外部參考（導入前查官方最新文件）：https://cbdata.dila.edu.tw/stable 、https://cbetaonline.dila.edu.tw/ 、https://github.com/cbeta-org/xml-p5 、https://cbeta.org/copyright 、https://dilabot.dila.edu.tw/ 、https://webkit.org/ 、https://learn.microsoft.com/aspnet/core/ 。不假定目前端點或合約、價格不變。
- 僅匯入有權使用的特定版本。古典原典、校訂成果、近現代註疏、課堂講義的授權不應混為一談。保存 license/source/attribution；權限不明即不散布。

## 9. 效能與可觀測性

- Tree layout 僅在結構變更重算，筆記計數以索引聚合；大型資料虛擬化大綱，避免整樹反覆 render；可視範圍渲染。
- 前端錯誤紀錄僅本機，支援匯出不含原文的診斷（schema/app version、error code、asset cache state、裝置/瀏覽器可選）。
- P1 metrics：來源成功率、429、超時、job latency、候選 count、token/查找量估計；無引文原文及私密 prompt。
- P0 測試：Vitest（domain/use cases）、fake-indexeddb（交易 fixture）、Playwright（Chromium/WebKit 模擬），真正 iPad 實機為最終驗收，不能用桌面模擬取代。
- 建置命令待 Codex 初始化 package.json 確定，最低提供 test、lint、typecheck、build、e2e 腳本；以 lockfile 固定相依版本。P1 提供 dotnet test。
