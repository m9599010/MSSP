# ADR 0001 — P0 本機筆記與草稿資料契約

- 日期：2026-12-23
- 狀態：已採用；M1-01，FR-01/06，AC-03/08/11
- 基準規格：DATABASE.md v1.0、ARCHITECTURE.md v1.0

## 決策

- 建立課程與唯一有效根節點使用同一 Dexie 交易。未歸類筆記以 nodeId: null 表示，課次可無當前節點。
- 本機 IndexedDB 第一版採 DATABASE.md 所列 P0 stores（語意邊依規格延後）。classNotes.revision 為資料交易修訂版，noteVersions.revision 為該次保存時的資料修訂版。
- classNotes.contentRevision 從 1 開始；只有筆記類別、引文線索、正文、原始簡記或關鍵字變動時才增加。單純位置變動或日後確認狀態變動可增加 entity revision，同時保留 contentRevision。未來 M1-06 的 confirmedNoteRevision 應對照 contentRevision，保留歷史核對，不因移動節點失效；P1 job 另需明確使用此內容基準。
- NoteFields.rawInput 保存完整未解析簡記，其他欄位保存解析與使用者編輯後內容；版本 snapshot 同時保存原始文字與 contentRevision。空白草稿允許持久化，正式筆記依類別驗證實質文字。
- 草稿新增欄位 revision 及 baseNoteRevision，前者以 expectedDraftRevision 檢查多分頁的寫入競爭，後者記錄開始編輯時的筆記 entity revision。過期草稿仍可持久化，正式保存須核對最新筆記 revision。該項失敗時保留雙方已提交的資料。
- classNotes.clientMutationId 保留建立操作；noteVersions 增加 clientMutationId、draftId（草稿保存時必填）、draftRevision（草稿保存時必填），並建立兩個唯一索引，作為建立及編輯的操作去重憑據。重送相同 draftId、draftRevision、clientMutationId 回傳同一歷史版本及目前筆記；不重複寫入。不同操作不得重用已消耗草稿識別碼。
- 正式保存於同一交易驗證課程、課次、節點、草稿及筆記基準；寫 classNotes、append-only noteVersions 並刪除對應 drafts，交易完成後才向應用層回報成功。錯誤轉為具體分類且保留既有資料。
- P0 UI 透過 Notebook / LocalRepository 呼叫資料用例。M1-02 起接入課程畫面，M1-04 接入 debounce 與草稿保存；M1-06 再接入手動引文。
- 完整備份 v1 契約必須含本 ADR 新增欄位及索引一致性驗證；未發布正式備份格式，目前無既有使用者資料需要遷移。M1-03 定義節點結構與循環檢查、M1-04 定義垃圾桶恢復時的版本行為。
- 不以清除資料庫處理錯誤；整合測試以獨立的假資料庫模擬升級失敗、交易中斷及多連線競爭。

## 驗證

見 docs/status.md 與 M1-01 自動化測試；iPad 主畫面、飛航模式、真實儲存壓力及長期保存仍須後續實機驗收。
