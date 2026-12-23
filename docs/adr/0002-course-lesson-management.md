# ADR 0002 — 課程、課次與未歸類管理

- 日期：2026-12-23
- 狀態：已採用；M1-02，FR-01/05、AC-10
- 基準：PRD.md、DATABASE.md、UIUX.md、ADR 0001

## 決策

- 課程可選 sourceKind=manual/demo，既有未指定者視為 manual；示範課程需由使用者明確建立，根節點沿用來源，課程與課次畫面顯示「示範資料」。不預填教授師科判或教材。
- 課次增加選填 status=active/archived；既有資料未定義時視為 active。沒有新增 object store 或索引，沿用 IndexedDB v1。
- 課程編輯標題與根節點同步提交；課次日期使用 YYYY-MM-DD，允許補登，當前節點須為同課程有效節點或 null。修改依 expectedRevision 檢查。
- 封存為唯讀，取消封存才允許新增或修改。課程與課次移至垃圾桶時寫入其 deletedAt 作父層 tombstone，子節點、課次、筆記、草稿、引文及版本保留；還原父層只清除其 deletedAt，不改變子層既有封存與刪除狀態。介面操作前顯示實際保留筆記、草稿與子節點數。
- appSettings 以 recent-course:<courseId>、recent-lesson:<lessonId> 記錄使用時間，以 currentContext 保存目前 courseId、lessonId、nodeId；封存或移除目前課程／課次時清除 context，仍保留最近使用歷史。失效節點回到 null 以便使用者在課次畫面修正。
- 首頁及課次頁透過 Notebook 注入 LocalRepository，從 Dexie 取得資料、未歸類數量及最近使用。課次管理介面可直接在 null 節點新增基本引文或其它類別筆記，300ms debounce 草稿保存、交易式正式保存及重載復原；編輯時可連續排隊刷寫，網頁內導覽遇未提交草稿先嘗試 flush。背景中斷及實機長期保存仍依 M3 驗收。
- M1-03 新增科判樹、節點歸位及大綱，M1-04 擴充既有 DraftSession 為完整簡記／詳細速記、典籍、各類型筆記編輯及垃圾桶功能。課程或課次管理的軟刪操作不硬刪原稿。
