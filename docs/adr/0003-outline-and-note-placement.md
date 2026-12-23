# ADR 0003 — 科判大綱、排序與筆記歸位

- 日期：2026-12-23
- 狀態：已採用；M1-03，FR-02/03、AC-04/10
- 基準：DATABASE.md、UIUX.md、ADR 0001、ADR 0002

## 決策

- 使用既有 mindMapNodes 與 course.rootNodeId，root 為唯一 parentId=null 的課程根節點。新增節點預設 outline 類型，來源依課程標示 manual/demo；根節點名稱由課程改名同步，根節點不可移動。
- Domain 在構建大綱時確認唯一 root、同課程、有效父節點、ID 唯一、可達性及無循環。結構操作透過同一 Dexie 交易重新驗證原始資料和 expectedRevision。moveNode 使用 parentId 和 beforeNodeId，null 排至最後，按鈕與桌面原生拖曳共用同一用例；只更新受影響的兄弟群組 order，節點身分、子孫及既有筆記關聯保持原有 ID。
- 新增、移動、改名、收合及書籤均使用本機資料層。課次大綱預設鎖定結構編輯，明確點選「編輯科判」才開放。課程詳情可編輯科判；封存或移除的課程／課次只允許本機暫時展開及閱讀。
- 課次大綱選取使用 Lesson.activeNodeId（可 null）及 currentContext 保存，提供上一／下一可見節點、書籤及定位。搜尋以 Unicode NFKC 及大小寫正規化比對文字，保留原始標題；顯示命中節點及其祖先，搜尋及定位的暫時展開不覆寫 collapsed。
- 未歸類筆記歸位或調整附掛位置僅改變 classNotes.nodeId、revision、updatedAt、latestVersionId；contentRevision、引文查找狀態、原始 Version ID 和全部文字不變。新增 reason=moved 的 NoteVersion，操作 UUID 去重，保存筆記與歷史同交易，拒絕跨課程、已封存課次及 stale revision。節點移動無須修改其附掛筆記。
- 本階段沿用 IndexedDB schema v1、既有索引與備份必要欄位；沒有新增相依套件或正式資料庫重置。
- M1-04 擴充完整速記／筆記編輯與垃圾桶規則；M1-05 將心智圖共用這份大綱資料及 nodeId。科判軟刪與子樹／附件／草稿重掛處理留在後續垃圾桶驗收，不在本階段提供永久刪除。
