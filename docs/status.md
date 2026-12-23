# 專案接續作業說明

- 日期：2026-12-23（Asia/Taipei）
- 當前階段：P0 / M1-01 核心資料層（完成，PASS）
- 需求 ID：FR-01、FR-06；AC-03、AC-08、AC-11（資料層驗證）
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

## M1-01 完成項目與決策

- Domain：P0 資料模型與欄位規則、UUID、UTC 日期、內容驗證、錯誤分類及查找狀態的純規則。
- Infrastructure：Dexie v1 共 12 個 stores，與 DATABASE.md 索引一致；未歸類以 nodeId: null 表示。新課程與唯一根節點同交易建立，課次檢查課程及節點參照。
- LocalRepository / Notebook：新增課程、課次及草稿、讀取、列表、正式保存及筆記歷史查詢；應用層等待完整交易提交才取得成功結果。M1-02 將接入課程畫面，M1-04 接入速記與 debounce 草稿保存。
- 版本、草稿基準、原始簡記及去重決策詳見 [ADR 0001](adr/0001-local-note-data-contract.md)，並已更新 DATABASE.md 的第一版契約。書寫原始資料不正規化、不截斷、不覆寫原始 NoteVersion。
- 筆記與歷史版本寫入、草稿清除同交易完成；配額及故障回滾、跨課程拒絕、同時保存去重、兩份編輯草稿衝突皆有測試。過期編輯草稿仍可保留文字，正式保存檢查最新筆記 revision。
- revision 與 contentRevision 分離，移動位置保存歷史且不使引文內容核對基準變動；後續 M1-06 使用 contentRevision。
- 新增精確版本 Dexie 4.4.7（執行期）及 fake-indexeddb 6.2.9（測試），兩者 Apache-2.0 授權。
- IndexedDB 瀏覽器驗證採測試專用獨立 Vite 建置，透過 4174 localhost 執行真實 IndexedDB；正式 App 建置與測試頁面資源分開。
- 未開放實際課堂輸入介面；課程及課堂操作仍須完成 M1-02 至 M1-06。正式環境沒有既有使用者資料需要遷移；升級測試採獨立 v1 fixture 與模擬下一版 migration。沒有刪除或重置正式資料庫的程式路徑。

## M1-01 測試結果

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

## 實機與功能驗收

- iPad 實機驗證：NOT RUN。
- ROADMAP T-01～T-18：P0 正式端到端驗收仍為 NOT RUN；M1-01 資料層相關 T-03/09/11/18 已有自動化部分驗證，詳細結果見上表。
- Service Worker、離線就緒、課堂速記介面、教材、完整備份功能尚待後續工作。
- 正式課堂使用須完成完整 P0 Gate 與 14 天實機驗收。

## 下一個最小增量

M1-02（FR-01/05，AC-10）：在現有 Notebook 與 LocalRepository 上實作課程、課次、未歸類與示範資料標籤之本機 CRUD 及介面，擴充 repository 的查詢與修改能力，透過交易維護根節點、soft delete、封存、最近使用等規則，先測試資料用例，再串接前端畫面。

其他規格補強待相關工作包處理：垃圾桶還原規則、備份容量一致、乾淨環境匯入、離線狀態優先順序、筆記本機搜尋及引文來源定位；以空白課程與明確標示示範資料供測試，尚無授權教材。
