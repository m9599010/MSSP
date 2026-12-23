# 專案接續作業說明

- 日期：2026-12-23（Asia/Taipei）
- 當前階段：P0 / M0-02 專案骨架初始化（完成，PASS）
- 需求 ID：NFR-01、NFR-05；M0-02
- 專案版本：0.0.1（開發骨架）

## 完成項目與決策

- M0-01 已完成六份規格、開發環境及風險盤點；使用者已確認開發計畫。
- 專案根目錄採用本規格所在目錄；本機 Git 已初始化 main，遠端 origin 設定為 git@github.com:m9599010/MSSP.git，初始化前查詢到遠端沒有 refs。
- apps/web 採 React、TypeScript strict、Vite，React Router 使用 hash 路由以支援將來靜態託管；採 Safari 17 建置目標及本機系統字型。
- 完成課程初始頁、使用說明與未知路由回復，採用 UIUX.md 主題 token、繁體中文與響應式導覽；資料功能尚待 M1。
- 建立 package.json、package-lock.json、ESLint、Vitest 和 Playwright 設定、單元及端對端測試；各套件精確鎖版。
- 初始 ESLint 9 安裝提示停止支援，已更新為相容的 ESLint 10。
- Git 忽略相依套件、建置產物、測試報告及 .env 等使用者環境檔案。尚未推送或部署。

## 開發及測試環境

- Windows x64 10.0.19043；Node.js 24.15.0；npm 11.12.1；Git 2.47.1.windows.2。
- React 19.3.1、React Router DOM 7.18.8、TypeScript 5.9.3、Vite 8.4.5、ESLint 10.17.0、Vitest 5.1.2、Playwright 1.66.1。
- Chromium 161.0.8219.4、WebKit 27.2（桌面模擬，iPad 橫向 viewport 1180×820）。
- iPad 實機基準（使用者提供）：iPad Air 第五代（M1），iPadOS 27.2.1，Safari／加入主畫面模式。

## 測試結果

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

## 實機與功能驗收

- iPad 實機驗證：NOT RUN。
- ROADMAP T-01～T-18：NOT RUN（M0-02 骨架測試不代表 P0 功能驗收）。
- Service Worker、離線就緒、資料庫、課堂速記、教材、完整備份功能尚待後續工作。
- 正式課堂使用須完成完整 P0 Gate 與 14 天實機驗收。

## 下一個最小增量

M1-01（FR-01/06，AC-03/08/11）：Domain types、Dexie v1、repository、交易、原始版本及草稿；先定案根節點、內容版本與 revision、草稿編輯基準與原始輸入、操作去重契約，建立單元與整合測試後再進入 M1-02。

其他規格補強待相關工作包處理：垃圾桶還原規則、備份容量一致、乾淨環境匯入、離線狀態優先順序、筆記本機搜尋及引文來源定位；以空白課程與明確標示示範資料供測試，尚無授權教材。
