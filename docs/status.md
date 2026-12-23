# 專案接續作業說明

- 日期：2026-12-23（Asia/Taipei）
- 當前階段：P0 / M1-03 科判樹與大綱（完成，PASS）
- 需求 ID：FR-02、FR-03；AC-04（科判結構與大綱）、AC-10（未歸類筆記事後歸位）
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

## M1-03 完成項目與決策

- 科判純規則與 repository 以既有 mindMapNodes / parentId / rootNodeId 建立唯一樹結構。驗證 ID、同課程有效父節點、唯一 root、連通性及無循環；新節點繼承 manual/demo 標籤，未建立權威科判資料。
- 課程及課次頁面接入科判大綱，新增、改名、移動（選擇父節點與插入位置）、上下排序與桌面拖曳採共用交易；同層 order 更新保留節點 ID、子孫與附掛筆記，不雙寫語意邊。課次預設鎖定結構編輯，須明確點選編輯科判。
- 收合與書籤持久化，搜尋採正規化比對原始節點標題、文字、來源，顯示符合與祖先路徑；搜尋與定位暫時展開不覆蓋 collapsed。支援上一／下一可見節點、定位及選取課次當前節點（Lesson.activeNodeId、currentContext）。封存狀態可唯讀瀏覽並暫時展開。
- 已儲存未歸類筆記可選擇目的節點歸位，也可調整位置或返回未歸類。畫面呈現完整節點路徑及附掛筆記數。歸位交易檢查課程、課次、節點、expectedRevision，新增 reason=moved 的不可變版本；操作 UUID 去重，原始筆記、contentRevision、查找狀態與引用歷史不變。
- 500 節點純規則測試驗證樹與搜尋；交易測試驗證故障回滾、跨課程與循環拒絕、多次重送歸位、封存及資料庫重開。
- 詳見 [ADR 0003](adr/0003-outline-and-note-placement.md) 及 DATABASE.md。IndexedDB schema v1 與 lockfile 皆未變更，無新增相依套件；未部署、未重置正式資料庫。
- 科判軟刪與子樹、附件、草稿重掛屬後續垃圾桶工作；M1-04 的完整速記及筆記編輯、M1-05 的心智圖切換仍待實作。

## M1-03 測試結果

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

## 實機與功能驗收

- iPad 實機驗證：NOT RUN。
- ROADMAP T-01～T-18：P0 正式端到端實機驗收仍為 NOT RUN；T-02/03/04/09/11/18 已有自動化部分驗證。AC-10 的無科判速記、未歸類歸位及重載保存已通過桌面雙瀏覽器端對端測試；AC-04 的節點身份、移動、收合、選取與附掛筆記已測，心智圖／大綱切換待 M1-05。
- Service Worker、離線就緒、完整簡記／詳細速記與筆記編輯、科判軟刪與垃圾桶重掛、心智圖、教材、完整備份功能尚待後續工作。
- 正式課堂使用須完成完整 P0 Gate 與 14 天實機驗收。

## 下一個最小增量

M1-04（FR-04～06，AC-02/03/09/10/11）：沿用現有 DraftSession、Notebook、大綱選取及歸位用例，完成課中快速引文簡記／詳細模式、近期典籍、各類型筆記、持久草稿、原始版本保留、保存錯誤及未歸類流程；先穩定資料契約及測試，再擴充介面。

其他規格補強待相關工作包處理：垃圾桶還原規則、備份容量一致、乾淨環境匯入、離線狀態優先順序、筆記本機搜尋及引文來源定位；以空白課程與明確標示示範資料供測試，尚無授權教材。
