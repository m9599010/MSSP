# 專案接續作業說明

- 日期：2026-12-23（Asia/Taipei）
- 當前階段：P0 / M2-03 最小離線 PWA 試用（正式網址部署與雙瀏覽器離線驗證 PASS；iPad 實機 NOT RUN；準備規劃 M1-06）
- 需求 ID：FR-10；AC-01/05/08/11/12（最小離線試用，完整 Gate 尚待）
- 專案版本：0.0.1（開發版；IndexedDB schema v1）

## M0-02 專案骨架（歷史）

- M0-01 已完成六份規格、開發環境及風險盤點；使用者已確認開發計畫。
- 專案根目錄採用本規格所在目錄；本機 Git 已初始化 main，遠端 origin 設定為 git@github.com:m9599010/MSSP.git，初始化前查詢到遠端沒有 refs。
- apps/web 採 React、TypeScript strict、Vite，React Router 使用 hash 路由以支援將來靜態託管；採 Safari 17 建置目標及本機系統字型。
- 完成課程初始頁、使用說明與未知路由回復，採用 UIUX.md 主題 token、繁體中文與響應式導覽；資料功能尚待 M1。
- 建立 package.json、package-lock.json、ESLint、Vitest 和 Playwright 設定、單元及端對端測試；各套件精確鎖版。
- 初始 ESLint 9 安裝提示停止支援，已更新為相容的 ESLint 10。
- Git 忽略相依套件、建置產物、測試報告及 .env 等使用者環境檔案。M0-02 commit dc93094 已推送至 origin/main；尚未部署。

## 開發及測試環境

- Windows x64 10.0.19043；Node.js 24.15.0；npm 11.12.1；Git 2.47.1.windows.2。
- React 19.3.1、React Router DOM 7.18.8、TypeScript 5.9.3、Vite 8.4.5、ESLint 10.17.0、Vitest 5.1.2、Playwright 1.66.1。
- Chromium 161.0.8219.4、WebKit 27.2（桌面模擬，iPad 橫向 viewport 1180×820）。
- iPad 實機基準（使用者提供）：iPad Air 第五代（M1），iPadOS 27.2.1，Safari／加入主畫面模式。

## M0-02 測試結果（歷史）

測試日期 2026-12-23；所有命令從 `apps/web` 執行，以下為最終 lockfile 的結果。

| 命令 | 結果 | 證據 |
|---|---|---|
| `npm ci --prefer-offline` | PASS | 182 套件重新安裝，audit 183 套件，0 已知漏洞 |
| `npm run typecheck` | PASS | TypeScript strict，exit 0 |
| `npm run lint` | PASS | ESLint 10，exit 0 |
| `npm run test` | PASS | 1 test file，3 tests passed；首頁、說明、未知路由 |
| `npm run build` | PASS | Vite 8.4.5；23 modules；JS 258.80 kB（gzip 82.34 kB），CSS 1.54 kB（gzip 0.75 kB） |
| `npx playwright install chromium webkit` | PASS | Chromium 161.0.8219.4 / WebKit 27.2 已安裝 |
| `npm run test:e2e` | PASS | 4 passed（Chromium 2 / WebKit 2），12.3s；正式建置、路由重載、無第三方請求、390px 窄版無水平溢出 |

- Lockfile SHA-256：`42185f730a8a24e615a5a9afc5bf26a8e28cf2a2988c27111906a26e137a68f7`。
- 建置產物：`dist/assets/index-DCrmIqzI.js`、`dist/assets/index-DYPg1su3.css`。
- 直接相依套件授權已從實際安裝的 package metadata 核對，均為 MIT 或 Apache-2.0；執行期 React、React DOM、React Router 皆為 MIT，其他建置與測試相依未載入使用者瀏覽器。
- 測試瀏覽器使用本機 localhost 4173；未公開部署。Playwright 顯示 NO_COLOR / FORCE_COLOR 環境變數警告，測試均通過。
- 初期正式建置 bundle 已檢查大小；iPad 啟動效能需於 M3 實測。

## M1-01 完成項目與決策（歷史，commit d41f72f 已推送 origin/main）

- Domain：P0 資料模型與欄位規則、UUID、UTC 日期、內容驗證、錯誤分類及查找狀態的純規則。
- Infrastructure：Dexie v1 共 12 個 stores，與 DATABASE.md 索引一致；未歸類以 nodeId: null 表示。新課程與唯一根節點同交易建立，課次檢查課程及節點參照。
- LocalRepository / Notebook：新增課程、課次及草稿、讀取、列表、正式保存及筆記歷史查詢；應用層等待完整交易提交才取得成功結果。M1-02 將接入課程畫面，M1-04 接入速記與 debounce 草稿保存。
- 版本、草稿基準、原始簡記及去重決策詳見 [ADR 0001](adr/0001-local-note-data-contract.md)，並已更新 DATABASE.md 的第一版契約。書寫原始資料不正規化、不截斷、不覆寫原始 NoteVersion。
- 筆記與歷史版本寫入、草稿清除同交易完成；配額及故障回滾、跨課程拒絕、同時保存去重、兩份編輯草稿衝突皆有測試。過期編輯草稿仍可保留文字，正式保存檢查最新筆記 revision。
- revision 與 contentRevision 分離，移動位置保存歷史且不使引文內容核對基準變動；後續 M1-06 使用 contentRevision。
- 新增精確版本 Dexie 4.4.7（執行期）及 fake-indexeddb 6.2.9（測試），兩者 Apache-2.0 授權。
- IndexedDB 瀏覽器驗證採測試專用獨立 Vite 建置，透過 4174 localhost 執行真實 IndexedDB；正式 App 建置與測試頁面資源分開。
- 未開放實際課堂輸入介面；課程及課堂操作仍須完成 M1-02 至 M1-06。正式環境沒有既有使用者資料需要遷移；升級測試採獨立 v1 fixture 與模擬下一版 migration。沒有刪除或重置正式資料庫的程式路徑。

## M1-01 測試結果（歷史）

測試日期 2026-12-23，Windows x64 10.0.19043，Node 24.15.0，npm 11.12.1，Chromium 161.0.8219.4 / WebKit 27.2。命令於 apps/web 執行。

| 命令 | 結果 | 證據 |
|---|---|---|
| `npm install --save-exact dexie@4.4.7` / `npm install --save-dev --save-exact fake-indexeddb@6.2.9` | PASS | 相依已精確鎖版；audit 185 套件，0 已知漏洞 |
| `npm ci --prefer-offline` | PASS | 鎖版重新安裝 184 套件，audit 185 套件，0 已知漏洞 |
| `npm run typecheck` | PASS | TypeScript strict，exit 0 |
| `npm run lint` | PASS | ESLint 10，exit 0 |
| `npm run test` | PASS | 3 test files，25 tests passed（8 unit / 17 integration），1.58s |
| `npm run build` | PASS | Vite 8.4.5；23 modules；JS 258.80 kB（gzip 82.34 kB），CSS 1.54 kB（gzip 0.75 kB） |
| `npm run test:e2e` | PASS | 6 passed（Chromium 3 / WebKit 3），16.5s；既有導覽回歸加上實際 IndexedDB 草稿與筆記於頁面重載及 DB 連線關閉重開後恢復 |

- Lockfile SHA-256：`7cc3d082696e787016d2abf4b50392dae820c6983a7009274840074118f28d3d`。
- 資料層測試位置：`apps/web/tests/unit/note-rules.test.ts`、`apps/web/tests/integration/local-repository.test.ts`、`apps/web/tests/e2e/database.spec.ts`。
- 初次整合測試 5 項失敗，原因為自訂錯誤名稱 DataError 與 IndexedDB 同名 DOMException 衝突，遭 Dexie 轉換；改用 DharmaNoteDataError 後全部通過。
- 首次 E2E WebKit 開發模式動態載入模組失敗（5/6 通過）；改用測試專用獨立建置後 Chromium／WebKit 全數通過。Playwright NO_COLOR / FORCE_COLOR 環境變數警告仍存在，無影響測試結果。

## M1-02 完成項目與決策（歷史，commit 7319f8e 已推送 origin/main）

- App 正式入口注入 Notebook，透過既有 LocalRepository 及 Dexie 讀寫本機課程、課次、筆記、草稿；新增課程首頁、課程詳情、課次詳情路由及響應式介面。
- 課程與課次皆可新增、編輯、封存、取消封存、移至垃圾桶及還原；課次可補登日期、摘要，選擇同課程目前節點或未歸類。課程改名與根節點同交易保存。
- CRUD 檢查 expectedRevision，跨課程節點拒絕；封存課程／課次只可閱讀。父層軟刪不硬刪原稿或子資料，還原保留子層先前狀態；封存、移除提示涉及的筆記及草稿／子節點數。
- appSettings 保存 recent-course、recent-lesson、currentContext，首頁依最近使用排列，並提供「繼續最近課次」。失效當前節點可重新選擇。
- 自製示範課程須使用者明確建立，課程、根節點標記 demo，課程及課次介面顯示示範資料；空白課程預設 manual，不預填教材或教授師科判。
- 基本未歸類速記支援引文、開示速記、疑問、心得、一般筆記，儲存於 nodeId: null；300ms debounce 持久化草稿，寫入序列化，正式保存仍走 M1-01 的交易及版本機制。筆記與草稿可於重載復原；未歸類數量自本機資料計算。
- 網頁內連結導覽遇到未提交草稿會先嘗試刷寫；交易失敗顯示具體原因並保留輸入、可重試。系統背景或關閉 App 仍只能依最後已提交資料復原，實機情境於 M3 驗收。
- 資料層契約詳 [ADR 0002](adr/0002-course-lesson-management.md) 與 DATABASE.md。Course.sourceKind 與 Lesson.status 為向後相容選填欄位（未指定分別視為 manual、active），未新增索引或 schema version，保留既有 M1-01 資料；無新增相依套件。

## M1-02 測試結果（歷史）

測試日期 2026-12-23，Windows x64 10.0.19043，Node 24.15.0，npm 11.12.1，Chromium 161.0.8219.4 / WebKit 27.2。命令於 apps/web 執行。

| 命令 | 結果 | 證據 |
|---|---|---|
| `npm run typecheck` | PASS | TypeScript strict，exit 0 |
| `npm run lint` | PASS | ESLint 10，exit 0 |
| `npm run test` | PASS | 4 test files，32 tests passed（8 unit / 24 integration），1.57s |
| `npm run build` | PASS | Vite 8.4.5；36 modules；JS 394.99 kB（gzip 123.84 kB），CSS 4.53 kB（gzip 1.55 kB） |
| `npm run test:e2e` | PASS | 14 passed（Chromium 7 / WebKit 7），36.8s；正式 UI CRUD、封存、垃圾桶還原、示範標籤、未歸類保存、草稿重載復原、快速導覽、配額故障重試、最近使用及既有回歸 |

- Lockfile SHA-256：`7cc3d082696e787016d2abf4b50392dae820c6983a7009274840074118f28d3d`，與已通過 M1-01 npm ci 的 lockfile 相同，未重新安裝。
- 建置產物：`dist/assets/index-Do8WhH45.js`、`dist/assets/index-CR1lFrLv.css`，資料層已進入正式 App bundle。
- 新增測試：`apps/web/tests/integration/course-management.test.ts`、`apps/web/tests/e2e/course-management.spec.ts`。實際瀏覽器使用隔離測試資料、測試 origin 與正式建置，配額不足由測試注入 QuotaExceededError 驗證；未清除真實資料庫。
- 桌面 Chromium / WebKit 橫向、820×1180 直向及既有 390px 窄版檢查，頁面沒有整體水平溢出；未測 iPadOS 軟鍵盤與真實持久性。
- Playwright NO_COLOR / FORCE_COLOR 環境變數警告仍存在，測試成功。正式 PWA 暫未安裝或部署。

## M1-03 完成項目與決策（歷史，commit f1545f6 已推送 origin/main）

- 科判純規則與 repository 以既有 mindMapNodes / parentId / rootNodeId 建立唯一樹結構。驗證 ID、同課程有效父節點、唯一 root、連通性及無循環；新節點繼承 manual/demo 標籤，未建立權威科判資料。
- 課程及課次頁面接入科判大綱，新增、改名、移動（選擇父節點與插入位置）、上下排序與桌面拖曳採共用交易；同層 order 更新保留節點 ID、子孫與附掛筆記，不雙寫語意邊。課次預設鎖定結構編輯，須明確點選編輯科判。
- 收合與書籤持久化，搜尋採正規化比對原始節點標題、文字、來源，顯示符合與祖先路徑；搜尋與定位暫時展開不覆蓋 collapsed。支援上一／下一可見節點、定位及選取課次當前節點（Lesson.activeNodeId、currentContext）。封存狀態可唯讀瀏覽並暫時展開。
- 已儲存未歸類筆記可選擇目的節點歸位，也可調整位置或返回未歸類。畫面呈現完整節點路徑及附掛筆記數。歸位交易檢查課程、課次、節點、expectedRevision，新增 reason=moved 的不可變版本；操作 UUID 去重，原始筆記、contentRevision、查找狀態與引用歷史不變。
- 500 節點純規則測試驗證樹與搜尋；交易測試驗證故障回滾、跨課程與循環拒絕、多次重送歸位、封存及資料庫重開。
- 詳見 [ADR 0003](adr/0003-outline-and-note-placement.md) 及 DATABASE.md。IndexedDB schema v1 與 lockfile 皆未變更，無新增相依套件；未部署、未重置正式資料庫。
- 科判軟刪與子樹、附件、草稿重掛屬後續垃圾桶工作；M1-04 的完整速記及筆記編輯、M1-05 的心智圖切換仍待實作。

## M1-03 測試結果（歷史）

測試日期 2026-12-23，Windows x64 10.0.19043，Node 24.15.0，npm 11.12.1，Chromium 161.0.8219.4 / WebKit 27.2。命令於 apps/web 執行。

| 命令 | 結果 | 證據 |
|---|---|---|
| `npm run typecheck` | PASS | TypeScript strict，exit 0 |
| `npm run lint` | PASS | ESLint 10，exit 0 |
| `npm run test` | PASS | 6 test files，44 tests passed（14 unit / 30 integration），1.10s |
| `npm run build` | PASS | Vite 8.4.5；39 modules；JS 413.10 kB（gzip 128.49 kB），CSS 5.93 kB（gzip 1.91 kB） |
| `npm run test:e2e` | PASS | 18 passed（Chromium 9 / WebKit 9），54.1s；既有回歸、科判新增改名拖曳或按鈕排序、收合搜尋、書籤、課次編輯鎖定、歸位與節點移動後重載、返回未歸類 |

- Lockfile SHA-256：`7cc3d082696e787016d2abf4b50392dae820c6983a7009274840074118f28d3d`，與已通過 M1-01 npm ci 的 lockfile 相同，未重新安裝。
- 建置產物：`dist/assets/index-CyAqRHax.js`、`dist/assets/index-D-kUpyYR.css`。
- 新增測試：`apps/web/tests/unit/outline.test.ts`、`apps/web/tests/integration/outline-repository.test.ts`、`apps/web/tests/e2e/outline.spec.ts`。
- 首次 E2E 16/18 通過，兩項歸位流程測試在原生 select 的精確 getByLabel 定位等待超時，已依當時瀏覽器 accessibility snapshot 改用 combobox role 與名稱定位；另加入課次科判預設編輯鎖定，重新正式建置後 18/18 測試通過。

## M1-04 完成項目與決策（歷史，commit 5482d71 已推送 origin/main）

- 課次正式介面加入五種快速記錄入口：引文、開示速記、疑問、心得、一般筆記；預設附掛有效當前節點，亦可直接新增未歸類筆記。桌面橫向大綱與速記雙欄，直向為響應式單欄。
- 引文簡記支援任意片段及 @典籍｜前文｜後文｜重點 解析預覽；全／半形分隔符皆可。原始 rawInput 逐字保存，不自動正規化或補造全文。詳細模式提供選填典籍、前文、後文、任意片段／重點及關鍵字；切換模式共用草稿，保留全部文字與解析欄位。獨立詳細重點不因修改既有簡記而遺失。
- 常用及近期典籍捷徑各最多 8 項，可編輯常用並選擇下一筆沿用來源。本機 ScriptureAlias 自動完成與名稱正規化去重；使用者手動名稱標示待查，沒有虛構 canonicalId 或原典。近期名稱、別名、正式筆記、原始／修訂版本與草稿移除同交易成功。
- Draft.entryMode 為向後相容選填欄位，沿用 DraftSession 300ms debounce、序列化刷寫、保存 UUID、revision 檢查、草稿重開與網頁內導覽前刷寫；提交完成才顯示已儲存。
- 已保存筆記可編輯，原始版本與所有修訂版本可查看。修訂檢查原始及最新歷史存在、編輯基準 revision，保留 originalVersionId，內容變動追加版本；已移除筆記進可還原垃圾桶，還原追加 reason=restored 版本，不改原稿與 contentRevision。科判軟刪／子樹重掛仍待後續工作。
- 配額或交易錯誤顯示尚未儲存與原因，保留當前欄位；可重試草稿、複製所有文字與來源，Clipboard API 不可用時提供唯讀文字選取；儲存空間估計依瀏覽器能力顯示。
- 資料契約詳 [ADR 0004](adr/0004-classroom-entry.md) 與 DATABASE.md。沿用 IndexedDB schema v1，無新增相依套件、沒有外部 API、無正式資料庫重置或部署。

## M1-04 測試結果

測試日期 2026-12-23，Windows x64 10.0.19043，Node 24.15.0，npm 11.12.1，Chromium 161.0.8219.4 / WebKit 27.2。命令於 apps/web 執行。

| 命令 | 結果 | 證據 |
|---|---|---|
| `npm run typecheck` | PASS | TypeScript strict，exit 0 |
| `npm run lint` | PASS | ESLint 10，exit 0 |
| `npm run test` | PASS | 8 test files，54 tests passed（20 unit / 34 integration），1.68s |
| `npm run build` | PASS | Vite 8.4.5；43 modules；JS 429.58 kB（gzip 132.86 kB），CSS 7.49 kB（gzip 2.24 kB） |
| `npm run test:e2e` | PASS | 24 passed（Chromium 12 / WebKit 12），1.0m；簡記解析、詳細模式轉換、草稿與模式重開、常用與近期典籍及續用、五類筆記、修訂版本、垃圾桶還原、配額錯誤與原文複製 fallback、既有回歸 |

- Lockfile SHA-256：`7cc3d082696e787016d2abf4b50392dae820c6983a7009274840074118f28d3d`，與已通過 M1-01 npm ci 的 lockfile 相同，未重新安裝。
- 建置產物：`dist/assets/index-NcX_AXwT.js`、`dist/assets/index-CovUMovX.css`。
- 新增測試：`apps/web/tests/unit/quick-entry.test.ts`、`apps/web/tests/integration/classroom-entry.test.ts`、`apps/web/tests/e2e/classroom-entry.spec.ts`。
- 終端與瀏覽器使用隔離假資料。故障測試注入配額與 Clipboard 拒絕，確認資料回滾、原文可選取、重試成功；未改動真實使用者資料。初次 typecheck 捕捉測試 tuple 索引型別，明確定義 tuple 後全數通過。Playwright NO_COLOR / FORCE_COLOR 警告不影響測試。
- 桌面瀏覽器橫向及 820×1180 直向操作、既有窄版回歸通過；未將這些測試視為 iPad 實機或速記時間驗收。

## M1-05 完成項目與決策（歷史，commit 5c2a928 已推送 origin/main）

- 課程及課次頁面提供 React Flow 心智圖及大綱切換。節點與連線是既有 parentId 科判樹的投影，使用原 UUID、同源排序、收合、搜尋、書籤及選取；顯示節點種類、完整路徑與本課次筆記數。
- 畫布支援拖曳平移、雙指捏合縮放、觸控縮放按鈕、trackpad 平移、全圖置中及目前節點定位。專注模式僅呈現選取分支，保留完整路徑；全課程搜尋可跨分支選取。
- 課次選取等待 IndexedDB 交易提交才更新 Lesson.activeNodeId，並防止過期讀取覆蓋；交易進行中鎖定速記入口，失敗保留原附掛位置。已開啟草稿在切換檢視時保持內容與附掛節點。
- 節點結構編輯使用既有 M1-03 交易、課次編輯鎖及排序控制；未新增圖形座標欄位或語意連線。使用純規則配置，500 節點 fixture 驗證樹形投影。
- 新增 React Flow @xyflow/react 13.1.0（MIT）精確鎖版；以本機靜態資源載入依賴及樣式。沿用 IndexedDB schema v1。決策詳 [ADR 0005](adr/0005-mind-map-view.md)。沒有外部 CDN、正式部署或資料庫重置。

## M1-05 測試結果

測試日期 2026-12-23，Windows x64 10.0.19043，Node 24.15.0，npm 11.12.1，Chromium 161.0.8219.4 / WebKit 27.2。命令於 apps/web 執行。

| 命令 | 結果 | 證據 |
|---|---|---|
| `npm ci --prefer-offline` | PASS | 204 套件重新安裝，audit 205 套件，0 已知漏洞 |
| `npm run typecheck` | PASS | TypeScript strict |
| `npm run lint` | PASS | ESLint 10 |
| `npm run test` | PASS | 9 test files，58 tests passed（24 unit / 34 integration），2.89s |
| `npm run build` | PASS | Vite 8.4.5；65 modules；主 JS 424.71 kB（gzip 131.87 kB），心智圖依賴 JS 258.79 kB（gzip 88.42 kB），runtime 0.59 kB，CSS 合計 25.45 kB |
| `npm run test:e2e` | PASS | 32 passed（Chromium 16 / WebKit 16），1.1m；共用選取與筆記附掛、草稿切換、定位、縮放、平移、專注搜尋、交易失敗及重載、既有回歸 |

- Lockfile SHA-256：`4d361847c0176fb194c1fefb1041c2c797720d5c364d2d9eb0f79d15cb2d70f1`。
- 建置產物：`dist/assets/index-BpeX667a.js`、`mindmap-vendor-B4yXnMPz.js`、`rolldown-runtime-Dl_DZoUm.js`、`index-DkXu_wUf.css`、`mindmap-vendor-BNjmgm1_.css`。HTML 靜態載入本機資源，後續 Service Worker 需完整預快取。
- 新增測試：`apps/web/tests/unit/mind-map-layout.test.ts`、`apps/web/tests/e2e/mind-map.spec.ts`。測試用人工建立課程及筆記，Chromium CDP 模擬雙指及單指觸控；WebKit 使用實際 tap 與合成觸控事件呼叫畫布事件處理器。測試注入選取交易配額錯誤驗證重試與原附掛位置。
- 首輪縮放測試因非同步置中時序未同步而失敗，WebKit 不支援測試直接建構 Touch；調整驗證及觸控事件模擬。完整回歸首輪 31/32 通過，WebKit 搜尋後切至心智圖的節點初始化等待造成圖面未定位，改以既有固定尺寸與畫布就緒定位後，該流程獨立重測通過。
- 建置存在 react-compiler-runtime 的 module-level directive 警告，Playwright 存在 NO_COLOR / FORCE_COLOR 環境變數警告。依賴拆分後每個 JS chunk 小於 500 kB；iPad 實機啟動效能尚待驗證。

## M2-03 最小 PWA 離線試用（使用者批准提前執行）

- 保留 M1-05 現有課程、心智圖、課堂速記、草稿及 IndexedDB schema v1。新增 web manifest、192/512 PNG icon、standalone 與自託管靜態資源。Vite 改用相對 base，支援 GitHub Pages 子路徑部署。
- 依最小試用範圍採原生 Service Worker 與 Vite 建置產生的完整檔案清單及內容雜湊，無新增 npm 依賴。安裝時所有核心資源必須預快取成功；只處理同 scope 首頁導航及明列 GET 靜態檔，hash 路由照常使用。更新不強制 skipWaiting、不自動重新載入；舊 worker 退場後只清理本 scope 舊版 shell 快取；不刪除 IndexedDB。
- 離線狀態須有實際控制中的 worker，逐一檢查核心 cache entry，並由 Notebook 執行 appSettings 交易內寫入、讀取、刪除獨立健康檢查 key；操作成功才顯示「離線就緒」。沒有將筆記或私密 API 回應加入快取。
- 指南提供 iPad Safari 加入主畫面、雙次飛航模式關閉重開與測試筆記保存。課後有更新時關閉全部 App 視窗再重新開啟；沒有強制課中更新。完整備份、教材 checksum、儲存持久性申請、明確更新同意及多分頁／migration Gate 仍待後續 M2 作業。
- 新增 tests/e2e/offline.spec.ts，雙瀏覽器以真正 offline context 測試先下載全部資源，關閉重開、建立課程與課次、心智圖切換、正式保存筆記並確認提交、再次離線開啟指定課次。首次測試發現 hash 導航需要移除 URL fragment 才比對 scope，已修正；WebKit 測試等待明確保存狀態才關閉。
- 測試環境與 M1-05 相同；lockfile 未變（SHA-256 4d361847c0176fb194c1fefb1041c2c797720d5c364d2d9eb0f79d15cb2d70f1）。

| 命令 | 結果 | 證據 |
|---|---|---|
| npm run typecheck | PASS | TypeScript strict |
| npm run lint | PASS | ESLint 10 |
| npm run test | PASS | 58/58（24 unit / 34 integration） |
| npm run build | PASS | 66 modules；版本化 SW 1008edae375a1895ad36、9 項核心靜態資源 |
| npm run test:e2e | PASS | 34/34（Chromium 17 / WebKit 17），1.2m；包含完整離線重開與正式筆記持久化 |

- 部署：已推送 main 程式 commit d8ea6bb 與獨立 gh-pages 靜態資源 commit 0e60b00，遠端 refs 已核對。使用者已於 GitHub Pages 設定 Deploy from a branch → gh-pages → /(root) → Save，並觸發 Actions `pages build and deployment`（Run ID `51288911439`，2026-12-23T08:41:14Z `completed / success`）。不修改 repo 可見性或啟用付費方案。
- 正式網址驗證（2026-12-23）：
  - `http://m9599010.github.io/MSSP/` → `301 Moved Permanently` → `https://m9599010.github.io/MSSP/`。
  - 核心資源 10/10（`index.html`、`manifest.webmanifest`、`sw.js`、`icon-192.png`、`icon-512.png` 及 5 項 `assets/*`）皆為 HTTP 200 OK 且 MIME type 正確。
  - 正式網址雙瀏覽器離線驗證（Playwright 隔離 Context，Chromium 161.0.8219.4 / WebKit 27.2）：兩者皆 **PASS**（Service Worker `controlled=true`、`state=activated`、`scope=https://m9599010.github.io/MSSP/`、`manifest=true`；離線關閉重開、心智圖切換、正式筆記保存與二次離線重開保留全部通過；0 外部請求、0 console 錯誤、0 pageerror、0 失敗請求）。
- iPad Air 第五代 iPadOS 27.2.1 安裝及真機飛航模式驗收 **NOT RUN**，已提供實機驗收清單交由使用者操作。正式 P0 Gate、長期保留與備份尚未完成。

## 實機與功能驗收

- iPad Air 第五代（iPadOS 27.2.1）實機驗證：NOT RUN。觸控、軟鍵盤、200% 字級、VoiceOver、500 節點畫布效能、PWA 安裝與離線重新啟動待實機驗收。
- ROADMAP T-01～T-18：P0 正式端到端實機驗收仍為 NOT RUN；T-02/03/04/09/10/11/18 已有自動化部分驗證。AC-02/03/10/11 的片段速記、草稿復原、未歸類歸位及儲存錯誤已通過桌面雙瀏覽器測試；AC-09 的修訂與原始版本已驗證，手動引文核對待 M1-06。AC-04 自動化驗證涵蓋節點身份、移動、收合、選取、筆記附掛與心智圖／大綱切換。
- 完整 Service Worker 更新與遷移驗收、教材離線完整性、科判軟刪與子樹垃圾桶重掛、手動引文核對、教材、完整備份功能尚待後續工作。
- 正式課堂使用須完成完整 P0 Gate 與 14 天實機驗收。

## 下一個最小增量

M1-06（FR-07/08，AC-09）：引文待查清單、條件搜尋、本機手動引用、核對及撤回，沿用原始版本與 contentRevision 契約。

其他規格補強待相關工作包處理：垃圾桶還原規則、備份容量一致、乾淨環境匯入、離線狀態優先順序、筆記本機搜尋及引文來源定位；以空白課程與明確標示示範資料供測試，尚無授權教材。
